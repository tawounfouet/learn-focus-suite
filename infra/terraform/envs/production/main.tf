# Production : VPS applicatif et VPS PostgreSQL (volume dédié) reliés par un
# réseau privé, compartiments R2 pour les médias et les sauvegardes pgBackRest.

locals {
  environment = "production"
  hostname    = "${var.subdomain}.${var.domain}"
}

module "hetzner" {
  source = "../../modules/hetzner"

  environment       = local.environment
  location          = var.location
  ssh_public_key    = var.ssh_public_key
  ssh_allowed_cidrs = var.ssh_allowed_cidrs
  app_server_type   = var.app_server_type
  create_db_server  = true
  db_server_type    = var.db_server_type
  db_volume_size    = var.db_volume_size
  server_backups    = true
  protect           = true
}

module "cloudflare" {
  source = "../../modules/cloudflare"

  environment = local.environment
  account_id  = var.cloudflare_account_id
  zone_id     = var.cloudflare_zone_id
  hostname    = local.hostname
  ipv4        = module.hetzner.app_ipv4
  ipv6        = module.hetzner.app_ipv6
  buckets     = ["media", "backups"]
}
