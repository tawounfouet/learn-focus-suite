# Socle Hetzner d'un environnement : réseau privé, pare-feux, VPS applicatif
# et, en option, VPS PostgreSQL avec un volume dédié aux données.

locals {
  labels = {
    project     = "learnhub"
    environment = var.environment
    managed-by  = "terraform"
  }

  # Adresses fixes dans le sous-réseau privé : l'inventaire Ansible et la
  # configuration PostgreSQL (pg_hba, listen_addresses) s'appuient dessus.
  app_private_ip = cidrhost(var.subnet_cidr, 10)
  db_private_ip  = cidrhost(var.subnet_cidr, 20)
}

resource "hcloud_ssh_key" "deploy" {
  name       = "learnhub-${var.environment}-deploy"
  public_key = var.ssh_public_key
  labels     = local.labels
}

resource "hcloud_network" "main" {
  name     = "learnhub-${var.environment}"
  ip_range = var.network_cidr
  labels   = local.labels
}

resource "hcloud_network_subnet" "main" {
  network_id   = hcloud_network.main.id
  type         = "cloud"
  network_zone = var.network_zone
  ip_range     = var.subnet_cidr
}

# Pare-feu du VPS applicatif : seuls HTTP et HTTPS sont publics, SSH est
# limité aux adresses d'administration et de la CI.
resource "hcloud_firewall" "app" {
  name   = "learnhub-${var.environment}-app"
  labels = local.labels

  rule {
    description = "SSH (administration, déploiement)"
    direction   = "in"
    protocol    = "tcp"
    port        = "22"
    source_ips  = var.ssh_allowed_cidrs
  }

  rule {
    description = "HTTP (redirection et challenge ACME)"
    direction   = "in"
    protocol    = "tcp"
    port        = "80"
    source_ips  = ["0.0.0.0/0", "::/0"]
  }

  rule {
    description = "HTTPS"
    direction   = "in"
    protocol    = "tcp"
    port        = "443"
    source_ips  = ["0.0.0.0/0", "::/0"]
  }

  rule {
    description = "HTTP/3"
    direction   = "in"
    protocol    = "udp"
    port        = "443"
    source_ips  = ["0.0.0.0/0", "::/0"]
  }

  rule {
    description = "Ping"
    direction   = "in"
    protocol    = "icmp"
    source_ips  = ["0.0.0.0/0", "::/0"]
  }
}

# Pare-feu du VPS PostgreSQL : rien de public hormis SSH. Le trafic du réseau
# privé n'est pas filtré par les pare-feux Hetzner ; PostgreSQL n'écoute que
# sur l'adresse privée et pg_hba n'accepte que le sous-réseau.
resource "hcloud_firewall" "db" {
  count  = var.create_db_server ? 1 : 0
  name   = "learnhub-${var.environment}-db"
  labels = local.labels

  rule {
    description = "SSH (administration)"
    direction   = "in"
    protocol    = "tcp"
    port        = "22"
    source_ips  = var.ssh_allowed_cidrs
  }

  rule {
    description = "Ping"
    direction   = "in"
    protocol    = "icmp"
    source_ips  = ["0.0.0.0/0", "::/0"]
  }
}

resource "hcloud_server" "app" {
  name               = "learnhub-${var.environment}-app"
  server_type        = var.app_server_type
  image              = var.image
  location           = var.location
  ssh_keys           = [hcloud_ssh_key.deploy.id]
  firewall_ids       = [hcloud_firewall.app.id]
  backups            = var.server_backups
  delete_protection  = var.protect
  rebuild_protection = var.protect
  labels             = merge(local.labels, { role = "app" })

  public_net {
    ipv4_enabled = true
    ipv6_enabled = true
  }

  network {
    network_id = hcloud_network.main.id
    ip         = local.app_private_ip
  }

  # Ansible se charge de toute la configuration ; on évite qu'un changement
  # d'image ou de clé recrée le serveur par accident.
  lifecycle {
    ignore_changes = [image, ssh_keys]
  }

  depends_on = [hcloud_network_subnet.main]
}

resource "hcloud_server" "db" {
  count              = var.create_db_server ? 1 : 0
  name               = "learnhub-${var.environment}-db"
  server_type        = var.db_server_type
  image              = var.image
  location           = var.location
  ssh_keys           = [hcloud_ssh_key.deploy.id]
  firewall_ids       = [hcloud_firewall.db[0].id]
  backups            = var.server_backups
  delete_protection  = var.protect
  rebuild_protection = var.protect
  labels             = merge(local.labels, { role = "db" })

  public_net {
    ipv4_enabled = true
    ipv6_enabled = true
  }

  network {
    network_id = hcloud_network.main.id
    ip         = local.db_private_ip
  }

  lifecycle {
    ignore_changes = [image, ssh_keys]
  }

  depends_on = [hcloud_network_subnet.main]
}

# Volume des données PostgreSQL : il survit à la reconstruction du serveur.
# Ansible le monte sur /var/lib/postgresql avant d'installer PostgreSQL.
resource "hcloud_volume" "pgdata" {
  count             = var.create_db_server ? 1 : 0
  name              = "learnhub-${var.environment}-pgdata"
  size              = var.db_volume_size
  location          = var.location
  format            = "ext4"
  delete_protection = var.protect
  labels            = merge(local.labels, { role = "db" })
}

resource "hcloud_volume_attachment" "pgdata" {
  count     = var.create_db_server ? 1 : 0
  volume_id = hcloud_volume.pgdata[0].id
  server_id = hcloud_server.db[0].id
  automount = false
}
