# Sorties du contrat commun des modules de calcul (INFRA.md, section 6). Elles doivent
# rester identiques d'un module à l'autre : voir tests/contract.tftest.hcl.

locals {
  db_data_device = var.create_db_server ? "/dev/disk/by-id/scsi-0DO_Volume_${local.volume_name}" : null
  # Adresses privées attribuées par le VPC de DigitalOcean (pas d'adresse fixe choisie).
  app_private_ip = digitalocean_droplet.vm["app"].ipv4_address_private
  db_private_ip  = var.create_db_server ? digitalocean_droplet.vm["db"].ipv4_address_private : null
}

module "inventory" {
  source = "../inventory"

  environment    = var.environment
  provider_name  = "digitalocean"
  bootstrap_user = "root"
  private_cidr   = var.subnet_cidr
  app = {
    name        = digitalocean_droplet.vm["app"].name
    public_ipv4 = digitalocean_reserved_ip.vm["app"].ip_address
    public_ipv6 = digitalocean_droplet.vm["app"].ipv6_address
    private_ip  = local.app_private_ip
  }
  db = var.create_db_server ? {
    name        = digitalocean_droplet.vm["db"].name
    public_ipv4 = digitalocean_reserved_ip.vm["db"].ip_address
    private_ip  = local.db_private_ip
    data_device = local.db_data_device
  } : null
}

output "provider_name" {
  description = "Fournisseur de calcul."
  value       = "digitalocean"
}

output "app_public_ipv4" {
  description = "Adresse IPv4 publique (IP réservée) du droplet applicatif."
  value       = digitalocean_reserved_ip.vm["app"].ip_address
}

output "app_public_ipv6" {
  description = "Adresse IPv6 publique du droplet applicatif (non réservée : change si le droplet est recréé)."
  value       = digitalocean_droplet.vm["app"].ipv6_address
}

output "app_private_ip" {
  description = "Adresse de la VM applicative dans le réseau privé."
  value       = local.app_private_ip
}

output "db_public_ipv4" {
  description = "Adresse IPv4 publique de la VM PostgreSQL (SSH uniquement), nulle sans VM PostgreSQL."
  value       = var.create_db_server ? digitalocean_reserved_ip.vm["db"].ip_address : null
}

output "db_private_ip" {
  description = "Adresse de PostgreSQL dans le réseau privé, nulle sans VM PostgreSQL."
  value       = local.db_private_ip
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
  description = "Utilisateur du premier passage Ansible."
  value       = "root"
}

output "ansible_inventory" {
  description = "Inventaire Ansible (YAML) du contrat commun."
  value       = module.inventory.yaml
}

output "inventory" {
  description = "Inventaire Ansible (objet), pour les tests de contrat."
  value       = module.inventory.data
}
