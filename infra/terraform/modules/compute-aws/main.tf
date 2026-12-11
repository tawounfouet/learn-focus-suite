# Module de calcul AWS, conforme au contrat commun (INFRA.md, section 6) : VPC et sous-réseau
# public, groupes de sécurité par rôle, IP Elastic, VM applicative et, en option, VM PostgreSQL
# avec un volume EBS dédié. Pas de service managé (ADR 0003).

locals {
  # Tailles abstraites du contrat (x86-64 : l'image de l'API est construite pour amd64).
  sizes = {
    small  = "t3a.medium" # 2 vCPU, 4 Go
    medium = "c6a.xlarge" # 4 vCPU, 8 Go
  }

  name = "learnhub-${var.environment}"

  # Adresses fixes dans le sous-réseau (AWS réserve les 4 premières).
  app_private_ip = cidrhost(var.subnet_cidr, 10)
  db_private_ip  = cidrhost(var.subnet_cidr, 20)

  # Pas d'IPv6 chez AWS en v1 : seules les adresses IPv4 autorisées en SSH sont reprises.
  ssh_cidrs_v4 = [for cidr in var.ssh_allowed_cidrs : cidr if !strcontains(cidr, ":")]

  vms = merge(
    {
      app = {
        size       = local.sizes[var.app_size]
        private_ip = local.app_private_ip
      }
    },
    var.create_db_server ? {
      db = {
        size       = local.sizes[var.db_size]
        private_ip = local.db_private_ip
      }
    } : {},
  )

  # Ports publics par rôle ; le trafic du sous-réseau (API vers PostgreSQL) est autorisé à part.
  public_ports = {
    app = [
      { port = 80, protocol = "tcp" },
      { port = 443, protocol = "tcp" },
      { port = 443, protocol = "udp" },
    ]
    db = []
  }
}

data "aws_region" "current" {}

# La région vient du fournisseur de la racine ; location doit la désigner (contrat commun).
check "region" {
  assert {
    condition     = data.aws_region.current.region == var.location
    error_message = "location (${var.location}) diffère de la région du fournisseur aws de la racine."
  }
}

data "aws_availability_zones" "available" {
  state = "available"
}

# Ubuntu 24.04 LTS publiée par Canonical.
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }

  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
}

resource "aws_vpc" "main" {
  cidr_block           = var.network_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = local.name }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = local.name }
}

resource "aws_subnet" "main" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = var.subnet_cidr
  availability_zone = data.aws_availability_zones.available.names[0]
  tags              = { Name = local.name }
}

resource "aws_route_table" "main" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = local.name }

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
}

resource "aws_route_table_association" "main" {
  subnet_id      = aws_subnet.main.id
  route_table_id = aws_route_table.main.id
}

resource "aws_key_pair" "deploy" {
  key_name   = "${local.name}-deploy"
  public_key = var.ssh_public_key
}

resource "aws_security_group" "vm" {
  for_each    = local.vms
  name        = "${local.name}-${each.key}"
  description = "LearnHub ${var.environment} (${each.key})"
  vpc_id      = aws_vpc.main.id
  tags        = { Name = "${local.name}-${each.key}" }

  dynamic "ingress" {
    for_each = length(local.ssh_cidrs_v4) > 0 ? [1] : []
    content {
      description = "SSH (administration, deploiement)"
      from_port   = 22
      to_port     = 22
      protocol    = "tcp"
      cidr_blocks = local.ssh_cidrs_v4
    }
  }

  dynamic "ingress" {
    for_each = local.public_ports[each.key]
    content {
      description = "Public ${ingress.value.protocol}/${ingress.value.port}"
      from_port   = ingress.value.port
      to_port     = ingress.value.port
      protocol    = ingress.value.protocol
      cidr_blocks = ["0.0.0.0/0"]
    }
  }

  ingress {
    description = "Sous-reseau prive (API vers PostgreSQL)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = [var.subnet_cidr]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_instance" "vm" {
  for_each                = local.vms
  ami                     = data.aws_ami.ubuntu.id
  instance_type           = each.value.size
  subnet_id               = aws_subnet.main.id
  private_ip              = each.value.private_ip
  vpc_security_group_ids  = [aws_security_group.vm[each.key].id]
  key_name                = aws_key_pair.deploy.key_name
  disable_api_termination = var.protect
  tags                    = { Name = "${local.name}-${each.key}", role = each.key }

  root_block_device {
    volume_size = 30
    volume_type = "gp3"
    encrypted   = true
  }

  # IMDSv2 obligatoire.
  metadata_options {
    http_tokens   = "required"
    http_endpoint = "enabled"
  }

  # Ansible se charge de toute la configuration ; une nouvelle AMI ne doit pas recréer la VM.
  lifecycle {
    ignore_changes = [ami]
  }
}

resource "aws_eip" "vm" {
  for_each = local.vms
  domain   = "vpc"
  instance = aws_instance.vm[each.key].id
  tags     = { Name = "${local.name}-${each.key}" }

  depends_on = [aws_internet_gateway.main]
}

# Volume des données PostgreSQL : il survit à la reconstruction de la VM. Livré vide ;
# Ansible le formate (ext4) et le monte sur /var/lib/postgresql (pg_data_device).
resource "aws_ebs_volume" "pgdata" {
  count             = var.create_db_server ? 1 : 0
  availability_zone = aws_subnet.main.availability_zone
  size              = var.db_disk_gb
  type              = "gp3"
  encrypted         = true
  tags              = { Name = "${local.name}-pgdata", role = "db" }
}

resource "aws_volume_attachment" "pgdata" {
  count       = var.create_db_server ? 1 : 0
  device_name = "/dev/sdf"
  volume_id   = aws_ebs_volume.pgdata[0].id
  instance_id = aws_instance.vm["db"].id
}
