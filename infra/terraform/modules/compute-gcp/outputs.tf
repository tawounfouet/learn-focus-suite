# Sorties du contrat commun des modules de calcul (INFRA.md, section 6). Elles doivent
# rester identiques d'un module à l'autre : voir tests/contract.tftest.hcl.

locals {
  db_data_device = var.create_db_server ? "/dev/disk/by-id/google-${local.data_device_name}" : null
}

module "inventory" {
  source = "../inventory"

  environment    = var.environment
  provider_name  = "gcp"
  bootstrap_user = var.admin_username
  private_cidr   = var.subnet_cidr
  app = {
    name        = google_compute_instance.vm["app"].name
    public_ipv4 = google_compute_address.vm["app"].address
    private_ip  = local.app_private_ip
  }
  db = var.create_db_server ? {
    name        = google_compute_instance.vm["db"].name
    public_ipv4 = google_compute_address.vm["db"].address
    private_ip  = local.db_private_ip
    data_device = local.db_data_device
  } : null
}

output "provider_name" {
  description = "Fournisseur de calcul."
  value       = "gcp"
}

output "app_public_ipv4" {
  description = "Adresse IPv4 externe statique de la VM applicative."
  value       = google_compute_address.vm["app"].address
}

output "app_public_ipv6" {
  description = "Adresse IPv6 publique de la VM applicative : pas d'IPv6 chez GCP en v1."
  value       = null
}

output "app_private_ip" {
  description = "Adresse de la VM applicative dans le réseau privé."
  value       = local.app_private_ip
}

output "db_public_ipv4" {
  description = "Adresse IPv4 publique de la VM PostgreSQL (SSH uniquement), nulle sans VM PostgreSQL."
  value       = var.create_db_server ? google_compute_address.vm["db"].address : null
}

output "db_private_ip" {
  description = "Adresse de PostgreSQL dans le réseau privé, nulle sans VM PostgreSQL."
  value       = var.create_db_server ? local.db_private_ip : null
}

output "db_data_device" {
  description = "Chemin stable du disque de données sur la VM PostgreSQL."
  value       = local.db_data_device
}

output "private_cidr" {
  description = "Sous-réseau privé."
  value       = var.subnet_cidr
}

output "bootstrap_user" {
  description = "Utilisateur du premier passage Ansible (clé SSH des métadonnées)."
  value       = var.admin_username
}

output "ansible_inventory" {
  description = "Inventaire Ansible (YAML) du contrat commun."
  value       = module.inventory.yaml
}

output "inventory" {
  description = "Inventaire Ansible (objet), pour les tests de contrat."
  value       = module.inventory.data
}
