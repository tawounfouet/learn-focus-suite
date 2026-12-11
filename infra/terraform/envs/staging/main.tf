# Recette : un VPS applicatif chez Hetzner, la base sur Neon (UE) et un
# compartiment R2 pour les médias. Pas de VPS PostgreSQL.

locals {
  environment = "staging"
  hostname    = "${var.subdomain}.${var.domain}"
}

module "hetzner" {
  source = "../../modules/hetzner"

  environment       = local.environment
  location          = var.location
  ssh_public_key    = var.ssh_public_key
  ssh_allowed_cidrs = var.ssh_allowed_cidrs
  app_server_type   = var.app_server_type
  create_db_server  = false
  server_backups    = false
  protect           = false
}

module "cloudflare" {
  source = "../../modules/cloudflare"

  environment = local.environment
  account_id  = var.cloudflare_account_id
  zone_id     = var.cloudflare_zone_id
  hostname    = local.hostname
  ipv4        = module.hetzner.app_ipv4
  ipv6        = module.hetzner.app_ipv6
  buckets     = ["media"]
}

resource "neon_project" "staging" {
  name       = "learnhub-${local.environment}"
  org_id     = var.neon_org_id
  region_id  = var.neon_region
  pg_version = 16

  # Plafond de l'offre gratuite ; la recette n'a pas besoin de plus.
  history_retention_seconds = 21600

  branch {
    name          = "main"
    database_name = "learnhub"
    role_name     = "learnhub"
  }
}
