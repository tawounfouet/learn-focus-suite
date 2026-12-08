output "app_url" {
  description = "Adresse de l'environnement."
  value       = "https://${local.hostname}"
}

output "active_provider" {
  description = "Fournisseur de calcul vers lequel pointe le domaine."
  value       = var.active_provider
}

# Variables Ansible de l'environnement : make inventory ENV=production
# (écrit inventories/production/group_vars/all/edge.yml).
output "ansible_vars" {
  description = "Variables Ansible issues de la couche commune (YAML)."
  value = yamlencode({
    app_domain        = local.hostname
    active_provider   = var.active_provider
    r2_endpoint       = module.edge.r2_endpoint
    r2_media_bucket   = module.edge.bucket_names["media"]
    r2_backups_bucket = module.edge.bucket_names["backups"]
  })
}
