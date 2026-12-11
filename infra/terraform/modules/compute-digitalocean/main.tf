# Module de calcul DigitalOcean, conforme au contrat commun (INFRA.md, section 6) : VPC, pare-feux
# par rôle, IP réservées, droplet applicatif et, en option, droplet PostgreSQL avec un volume
# dédié, le tout regroupé dans un projet DigitalOcean. Pas de service managé (ADR 0003).

locals {
  # Tailles abstraites du contrat.
  sizes = {
    small  = "s-2vcpu-4gb" # 2 vCPU, 4 Go
    medium = "s-4vcpu-8gb" # 4 vCPU, 8 Go
  }

  name = "learnhub-${var.environment}"

  vms = merge(
    { app = { size = local.sizes[var.app_size] } },
    var.create_db_server ? { db = { size = local.sizes[var.db_size] } } : {},
  )

  # Le nom du volume fixe son chemin sur le droplet : /dev/disk/by-id/scsi-0DO_Volume_<nom>.
  volume_name = "${local.name}-pgdata"
}

resource "digitalocean_ssh_key" "deploy" {
  name       = "${local.name}-deploy"
  public_key = var.ssh_public_key
}

resource "digitalocean_vpc" "main" {
  name     = local.name
  region   = var.location
  ip_range = var.subnet_cidr
}

resource "digitalocean_droplet" "vm" {
  for_each   = local.vms
  name       = "${local.name}-${each.key}"
  region     = var.location
  size       = each.value.size
  image      = "ubuntu-24-04-x64"
  vpc_uuid   = digitalocean_vpc.main.id
  ssh_keys   = [digitalocean_ssh_key.deploy.fingerprint]
  ipv6       = true
  monitoring = true
  tags       = ["learnhub", var.environment, each.key]

  # Ansible se charge de toute la configuration ; une nouvelle image ou une autre clé ne
  # doivent pas recréer le droplet par accident.
  lifecycle {
    ignore_changes = [image, ssh_keys]
  }
}

# Adresse IPv4 fixe : elle survit à la reconstruction du droplet.
resource "digitalocean_reserved_ip" "vm" {
  for_each   = local.vms
  region     = var.location
  droplet_id = digitalocean_droplet.vm[each.key].id
}

resource "digitalocean_firewall" "app" {
  name        = "${local.name}-app"
  droplet_ids = [digitalocean_droplet.vm["app"].id]

  dynamic "inbound_rule" {
    for_each = length(var.ssh_allowed_cidrs) > 0 ? [1] : []
    content {
      protocol         = "tcp"
      port_range       = "22"
      source_addresses = var.ssh_allowed_cidrs
    }
  }

  inbound_rule {
    protocol         = "tcp"
    port_range       = "80"
    source_addresses = ["0.0.0.0/0", "::/0"]
  }

  inbound_rule {
    protocol         = "tcp"
    port_range       = "443"
    source_addresses = ["0.0.0.0/0", "::/0"]
  }

  inbound_rule {
    protocol         = "udp"
    port_range       = "443"
    source_addresses = ["0.0.0.0/0", "::/0"]
  }

  inbound_rule {
    protocol         = "icmp"
    source_addresses = ["0.0.0.0/0", "::/0"]
  }

  outbound_rule {
    protocol              = "tcp"
    port_range            = "1-65535"
    destination_addresses = ["0.0.0.0/0", "::/0"]
  }

  outbound_rule {
    protocol              = "udp"
    port_range            = "1-65535"
    destination_addresses = ["0.0.0.0/0", "::/0"]
  }

  outbound_rule {
    protocol              = "icmp"
    destination_addresses = ["0.0.0.0/0", "::/0"]
  }
}

resource "digitalocean_firewall" "db" {
  count       = var.create_db_server ? 1 : 0
  name        = "${local.name}-db"
  droplet_ids = [digitalocean_droplet.vm["db"].id]

  dynamic "inbound_rule" {
    for_each = length(var.ssh_allowed_cidrs) > 0 ? [1] : []
    content {
      protocol         = "tcp"
      port_range       = "22"
      source_addresses = var.ssh_allowed_cidrs
    }
  }

  # PostgreSQL depuis le VPC uniquement.
  inbound_rule {
    protocol         = "tcp"
    port_range       = "5432"
    source_addresses = [var.subnet_cidr]
  }

  inbound_rule {
    protocol         = "icmp"
    source_addresses = ["0.0.0.0/0", "::/0"]
  }

  outbound_rule {
    protocol              = "tcp"
    port_range            = "1-65535"
    destination_addresses = ["0.0.0.0/0", "::/0"]
  }

  outbound_rule {
    protocol              = "udp"
    port_range            = "1-65535"
    destination_addresses = ["0.0.0.0/0", "::/0"]
  }

  outbound_rule {
    protocol              = "icmp"
    destination_addresses = ["0.0.0.0/0", "::/0"]
  }
}

# Volume des données PostgreSQL : il survit à la reconstruction du droplet. Formaté en ext4
# par DigitalOcean ; Ansible le monte sur /var/lib/postgresql (pg_data_device).
resource "digitalocean_volume" "pgdata" {
  count                   = var.create_db_server ? 1 : 0
  name                    = local.volume_name
  region                  = var.location
  size                    = var.db_disk_gb
  initial_filesystem_type = "ext4"
  description             = "Données PostgreSQL de LearnHub (${var.environment})"
  tags                    = ["learnhub", var.environment, "db"]
}

resource "digitalocean_volume_attachment" "pgdata" {
  count      = var.create_db_server ? 1 : 0
  droplet_id = digitalocean_droplet.vm["db"].id
  volume_id  = digitalocean_volume.pgdata[0].id
}

resource "digitalocean_project" "main" {
  name        = local.name
  description = "LearnHub, environnement ${var.environment} (géré par Terraform)"
  purpose     = "Web Application"
  environment = var.environment == "production" ? "Production" : "Staging"
  resources = concat(
    [for vm in digitalocean_droplet.vm : vm.urn],
    [for volume in digitalocean_volume.pgdata : volume.urn],
  )
}
