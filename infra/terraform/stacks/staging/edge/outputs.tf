output "app_url" {
  description = "Adresse de l'environnement."
  value       = "https://${local.hostname}"
}

output "active_provider" {
  description = "Fournisseur de calcul vers lequel pointe le domaine."
  value       = var.active_provider
}

# Variables Ansible de l'environnement : make inventory ENV=staging
# (écrit inventories/staging/group_vars/all/edge.yml).
output "ansible_vars" {
  description = "Variables Ansible issues de la couche commune (YAML)."
  value = yamlencode({
    app_domain      = local.hostname
    active_provider = var.active_provider
    r2_endpoint     = module.edge.r2_endpoint
    r2_media_bucket = module.edge.bucket_names["media"]
  })
}

# Chaîne de connexion de l'API (pilote asyncpg). À copier dans le coffre Ansible de la
# recette : tofu output -raw database_url
output "database_url" {
  description = "Chaîne de connexion SQLAlchemy à la base Neon."
  sensitive   = true
  value = format(
    "postgresql+asyncpg://%s:%s@%s/%s?ssl=require",
    neon_project.staging.database_user,
    urlencode(neon_project.staging.database_password),
    neon_project.staging.database_host,
    neon_project.staging.database_name,
  )
}
