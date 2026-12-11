terraform {
  required_version = ">= 1.10"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
    neon = {
      source  = "kislerdm/neon"
      version = ">= 0.9.0, < 1.0.0"
    }
  }

  # État dans R2 (API S3). Compartiment et point d'accès : infra/terraform/backend.hcl
  #   tofu init -backend-config=../../../backend.hcl   (ou make init)
  backend "s3" {
    key                         = "staging/edge/terraform.tfstate"
    region                      = "auto"
    use_lockfile                = true
    use_path_style              = true
    skip_credentials_validation = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_metadata_api_check     = true
    skip_s3_checksum            = true
  }
}

# Jetons lus dans l'environnement : CLOUDFLARE_API_TOKEN, NEON_API_KEY.
# État des racines de calcul : variables state_access_key et state_secret_key (jeton R2 de l'état).
provider "cloudflare" {}
provider "neon" {}
