# Module de calcul GCP, conforme au contrat commun (INFRA.md, section 6) : réseau VPC en mode
# personnalisé, règles de pare-feu par étiquette, IP externes statiques, VM applicative et, en
# option, VM PostgreSQL avec un disque persistant dédié. Pas de service managé (ADR 0003).
# Le projet GCP vient du fournisseur de la racine (un projet par environnement, conseillé).

locals {
  # Tailles abstraites du contrat (x86-64).
  sizes = {
    small  = "e2-medium"        # 2 vCPU partagés, 4 Go
    medium = "e2-custom-4-8192" # 4 vCPU, 8 Go
  }

  name = "learnhub-${var.environment}"
  zone = "${var.location}-${var.zone_suffix}"

  # Adresses fixes dans le sous-réseau (GCP réserve les 2 premières et les 2 dernières).
  app_private_ip = cidrhost(var.subnet_cidr, 10)
  db_private_ip  = cidrhost(var.subnet_cidr, 20)

  # Pas d'IPv6 chez GCP en v1 : seules les adresses IPv4 autorisées en SSH sont reprises.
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

  # Le nom du disque attaché fixe son chemin sur la VM : /dev/disk/by-id/google-<nom>.
  data_device_name = "pgdata"
}

resource "google_compute_network" "main" {
  name                    = local.name
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "main" {
  name          = local.name
  region        = var.location
  network       = google_compute_network.main.id
  ip_cidr_range = var.subnet_cidr
}

resource "google_compute_firewall" "ssh" {
  count         = length(local.ssh_cidrs_v4) > 0 ? 1 : 0
  name          = "${local.name}-ssh"
  network       = google_compute_network.main.id
  direction     = "INGRESS"
  source_ranges = local.ssh_cidrs_v4
  target_tags   = ["${local.name}-app", "${local.name}-db"]

  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
}

resource "google_compute_firewall" "web" {
  name          = "${local.name}-web"
  network       = google_compute_network.main.id
  direction     = "INGRESS"
  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["${local.name}-app"]

  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }

  allow {
    protocol = "udp"
    ports    = ["443"]
  }
}

# Trafic du sous-réseau (API vers PostgreSQL).
resource "google_compute_firewall" "internal" {
  name          = "${local.name}-internal"
  network       = google_compute_network.main.id
  direction     = "INGRESS"
  source_ranges = [var.subnet_cidr]
  target_tags   = ["${local.name}-app", "${local.name}-db"]

  allow {
    protocol = "all"
  }
}

resource "google_compute_address" "vm" {
  for_each     = local.vms
  name         = "${local.name}-${each.key}"
  region       = var.location
  address_type = "EXTERNAL"
}

resource "google_compute_instance" "vm" {
  for_each            = local.vms
  name                = "${local.name}-${each.key}"
  zone                = local.zone
  machine_type        = each.value.size
  tags                = ["${local.name}-${each.key}"]
  labels              = { project = "learnhub", environment = var.environment, role = each.key }
  deletion_protection = var.protect

  boot_disk {
    initialize_params {
      image = "ubuntu-os-cloud/ubuntu-2404-lts-amd64"
      size  = 30
      type  = "pd-balanced"
    }
  }

  network_interface {
    subnetwork = google_compute_subnetwork.main.id
    network_ip = each.value.private_ip

    access_config {
      nat_ip = google_compute_address.vm[each.key].address
    }
  }

  metadata = {
    # Clé de l'administrateur initial ; OS Login désactivé pour que la clé des métadonnées
    # soit prise en compte même si le projet l'active par défaut.
    ssh-keys       = "${var.admin_username}:${var.ssh_public_key}"
    enable-oslogin = "FALSE"
  }

  # Ansible se charge de toute la configuration ; le disque de données est attaché à part.
  lifecycle {
    ignore_changes = [boot_disk[0].initialize_params[0].image, metadata["ssh-keys"], attached_disk]
  }
}

# Disque des données PostgreSQL : il survit à la reconstruction de la VM. Livré vide ;
# Ansible le formate (ext4) et le monte sur /var/lib/postgresql (pg_data_device).
resource "google_compute_disk" "pgdata" {
  count  = var.create_db_server ? 1 : 0
  name   = "${local.name}-pgdata"
  zone   = local.zone
  size   = var.db_disk_gb
  type   = "pd-balanced"
  labels = { project = "learnhub", environment = var.environment, role = "db" }
}

resource "google_compute_attached_disk" "pgdata" {
  count       = var.create_db_server ? 1 : 0
  disk        = google_compute_disk.pgdata[0].id
  instance    = google_compute_instance.vm["db"].id
  device_name = local.data_device_name
}
