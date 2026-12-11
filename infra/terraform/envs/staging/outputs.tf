output "app_url" {
  description = "Adresse de la recette."
  value       = "https://${local.hostname}"
}

output "app_ipv4" {
  description = "Adresse IPv4 du VPS applicatif."
  value       = module.hetzner.app_ipv4
}

# Chaîne de connexion de l'API (pilote asyncpg). À copier dans le coffre
# Ansible de la recette : tofu output -raw database_url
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

# Inventaire Ansible : make inventory ENV=staging
output "ansible_inventory" {
  description = "Inventaire Ansible de la recette (YAML)."
  value = yamlencode({
    all = {
      vars = {
        lh_environment  = local.environment
        app_domain      = local.hostname
        r2_endpoint     = module.cloudflare.r2_endpoint
        r2_media_bucket = module.cloudflare.bucket_names["media"]
      }
      children = {
        app = {
          hosts = {
            "learnhub-${local.environment}-app" = {
              ansible_host = module.hetzner.app_ipv4
              private_ip   = module.hetzner.app_private_ip
            }
          }
        }
        db = { hosts = {} }
      }
    }
  })
}
