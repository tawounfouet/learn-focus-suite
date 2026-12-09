# Sorties du contrat, lues par la racine edge (terraform_remote_state) et par
# « make inventory » (ansible_inventory).

output "provider_name" {
  value = module.compute.provider_name
}

output "app_public_ipv4" {
  value = module.compute.app_public_ipv4
}

output "app_public_ipv6" {
  value = module.compute.app_public_ipv6
}

output "app_private_ip" {
  value = module.compute.app_private_ip
}

output "db_public_ipv4" {
  value = module.compute.db_public_ipv4
}

output "db_private_ip" {
  value = module.compute.db_private_ip
}

output "db_data_device" {
  value = module.compute.db_data_device
}

output "private_cidr" {
  value = module.compute.private_cidr
}

output "bootstrap_user" {
  value = module.compute.bootstrap_user
}

output "ansible_inventory" {
  description = "Inventaire Ansible : make inventory ENV=<env> PROVIDER=<fournisseur>."
  value       = module.compute.ansible_inventory
}
