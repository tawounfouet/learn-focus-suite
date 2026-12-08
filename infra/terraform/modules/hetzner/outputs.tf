output "app_ipv4" {
  description = "Adresse IPv4 publique du VPS applicatif."
  value       = hcloud_server.app.ipv4_address
}

output "app_ipv6" {
  description = "Adresse IPv6 publique du VPS applicatif."
  value       = hcloud_server.app.ipv6_address
}

output "app_private_ip" {
  description = "Adresse du VPS applicatif dans le réseau privé."
  value       = local.app_private_ip
}

output "db_ipv4" {
  description = "Adresse IPv4 publique du VPS PostgreSQL (SSH uniquement)."
  value       = var.create_db_server ? hcloud_server.db[0].ipv4_address : null
}

output "db_private_ip" {
  description = "Adresse du VPS PostgreSQL dans le réseau privé."
  value       = var.create_db_server ? local.db_private_ip : null
}

output "db_volume_id" {
  description = "Identifiant du volume des données PostgreSQL (monté par Ansible)."
  value       = var.create_db_server ? hcloud_volume.pgdata[0].id : null
}

output "subnet_cidr" {
  description = "Sous-réseau privé."
  value       = var.subnet_cidr
}
