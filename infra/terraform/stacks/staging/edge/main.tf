# Recette : couche commune Cloudflare (ADR 0003). Le domaine pointe vers la VM
# applicative du fournisseur désigné par active_provider, lue dans l'état de sa racine.
# Ordre : appliquer d'abord la racine du fournisseur (stacks/staging/<fournisseur>), puis celle-ci.

locals {
  environment = "staging"
  hostname    = "${var.subdomain}.${var.domain}"
}

data "terraform_remote_state" "compute" {
  backend = "s3"

  config = {
    bucket                      = var.state_bucket
    key                         = "${local.environment}/${var.active_provider}/terraform.tfstate"
    region                      = "auto"
    endpoints                   = { s3 = "https://${var.cloudflare_account_id}.eu.r2.cloudflarestorage.com" }
    access_key                  = var.state_access_key
    secret_key                  = var.state_secret_key
    use_path_style              = true
    skip_credentials_validation = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_metadata_api_check     = true
    skip_s3_checksum            = true
  }
}

module "edge" {
  source = "../../../modules/edge"

  environment        = local.environment
  account_id         = var.cloudflare_account_id
  zone_id            = var.cloudflare_zone_id
  hostname           = local.hostname
  ipv4               = data.terraform_remote_state.compute.outputs.app_public_ipv4
  ipv6               = data.terraform_remote_state.compute.outputs.app_public_ipv6
  ttl                = var.dns_ttl
  buckets            = ["media"]
  media_cors_origins = ["https://${local.hostname}"]
}

resource "neon_project" "staging" {
  name       = "learnhub-staging"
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
