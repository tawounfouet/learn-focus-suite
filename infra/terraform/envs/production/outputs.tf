output "app_url" {
  description = "Adresse de la production."
  value       = "https://${local.hostname}"
}

output "app_ipv4" {
  description = "Adresse IPv4 du VPS applicatif."
  value       = module.hetzner.app_ipv4
}

output "db_ipv4" {
  description = "Adresse IPv4 du VPS PostgreSQL (SSH uniquement)."
  value       = module.hetzner.db_ipv4
}

# Inventaire Ansible : make inventory ENV=production
output "ansible_inventory" {
  description = "Inventaire Ansible de la production (YAML)."
  value = yamlencode({
    all = {
      vars = {
        lh_environment    = local.environment
        app_domain        = local.hostname
        subnet_cidr       = module.hetzner.subnet_cidr
        db_private_ip     = module.hetzner.db_private_ip
        r2_endpoint       = module.cloudflare.r2_endpoint
        r2_media_bucket   = module.cloudflare.bucket_names["media"]
        r2_backups_bucket = module.cloudflare.bucket_names["backups"]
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
        db = {
          hosts = {
            "learnhub-${local.environment}-db" = {
              ansible_host = module.hetzner.db_ipv4
              private_ip   = module.hetzner.db_private_ip
              pg_volume_id = module.hetzner.db_volume_id
            }
          }
        }
      }
    }
  })
}
