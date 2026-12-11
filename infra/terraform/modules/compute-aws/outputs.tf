# Sorties du contrat commun des modules de calcul (INFRA.md, section 6). Elles doivent
# rester identiques d'un module à l'autre : voir tests/contract.tftest.hcl.

locals {
  # Sur les instances Nitro, le volume EBS apparaît en NVMe : le seul chemin stable est
  # celui qui contient l'identifiant du volume, sans tiret.
  db_data_device = var.create_db_server ? "/dev/disk/by-id/nvme-Amazon_Elastic_Block_Store_${replace(aws_ebs_volume.pgdata[0].id, "-", "")}" : null
}

module "inventory" {
  source = "../inventory"

  environment    = var.environment
  provider_name  = "aws"
  bootstrap_user = "ubuntu"
  private_cidr   = var.subnet_cidr
  app = {
    name        = aws_instance.vm["app"].tags["Name"]
    public_ipv4 = aws_eip.vm["app"].public_ip
    private_ip  = local.app_private_ip
  }
  db = var.create_db_server ? {
    name        = aws_instance.vm["db"].tags["Name"]
    public_ipv4 = aws_eip.vm["db"].public_ip
    private_ip  = local.db_private_ip
    data_device = local.db_data_device
  } : null
}

output "provider_name" {
  description = "Fournisseur de calcul."
  value       = "aws"
}

output "app_public_ipv4" {
  description = "Adresse IPv4 publique (Elastic IP) de la VM applicative."
  value       = aws_eip.vm["app"].public_ip
}

output "app_public_ipv6" {
  description = "Adresse IPv6 publique de la VM applicative : pas d'IPv6 chez AWS en v1."
  value       = null
}

output "app_private_ip" {
  description = "Adresse de la VM applicative dans le réseau privé."
  value       = local.app_private_ip
}

output "db_public_ipv4" {
  description = "Adresse IPv4 publique de la VM PostgreSQL (SSH uniquement), nulle sans VM PostgreSQL."
  value       = var.create_db_server ? aws_eip.vm["db"].public_ip : null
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
  description = "Utilisateur du premier passage Ansible (celui des AMI Ubuntu)."
  value       = "ubuntu"
}

output "ansible_inventory" {
  description = "Inventaire Ansible (YAML) du contrat commun."
  value       = module.inventory.yaml
}

output "inventory" {
  description = "Inventaire Ansible (objet), pour les tests de contrat."
  value       = module.inventory.data
}
