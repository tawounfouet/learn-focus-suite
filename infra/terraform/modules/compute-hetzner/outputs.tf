# Sorties du contrat commun des modules de calcul (INFRA.md, section 6). Elles doivent
# rester identiques d'un module à l'autre : voir tests/contract.tftest.hcl.

locals {
  db_data_device = var.create_db_server ? "/dev/disk/by-id/scsi-0HC_Volume_${hcloud_volume.pgdata[0].id}" : null
}

module "inventory" {
  source = "../inventory"

  environment    = var.environment
  provider_name  = "hetzner"
  bootstrap_user = "root"
  private_cidr   = var.subnet_cidr
  app = {
    name        = hcloud_server.app.name
    public_ipv4 = hcloud_server.app.ipv4_address
    public_ipv6 = hcloud_server.app.ipv6_address
    private_ip  = local.app_private_ip
  }
  db = var.create_db_server ? {
    name        = hcloud_server.db[0].name
    public_ipv4 = hcloud_server.db[0].ipv4_address
    private_ip  = local.db_private_ip
    data_device = local.db_data_device
  } : null
}

output "provider_name" {
  description = "Fournisseur de calcul."
  value       = "hetzner"
}

output "app_public_ipv4" {
  description = "Adresse IPv4 publique de la VM applicative."
  value       = hcloud_server.app.ipv4_address
}

output "app_public_ipv6" {
  description = "Adresse IPv6 publique de la VM applicative (nulle si absente)."
  value       = hcloud_server.app.ipv6_address
}

output "app_private_ip" {
  description = "Adresse de la VM applicative dans le réseau privé."
  value       = local.app_private_ip
}

output "db_public_ipv4" {
  description = "Adresse IPv4 publique de la VM PostgreSQL (SSH uniquement), nulle sans VM PostgreSQL."
  value       = var.create_db_server ? hcloud_server.db[0].ipv4_address : null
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
