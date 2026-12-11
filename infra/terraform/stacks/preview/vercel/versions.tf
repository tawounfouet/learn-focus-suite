terraform {
  required_version = ">= 1.10"

  required_providers {
    vercel = {
      source  = "vercel/vercel"
      version = ">= 3.0, < 5.0"
    }
    neon = {
      source  = "kislerdm/neon"
      version = ">= 0.9.0, < 1.0.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # État dans R2 (API S3). Compartiment et point d'accès : infra/terraform/backend.hcl
  #   tofu init -backend-config=../../../backend.hcl   (ou make init ENV=preview ROOT=vercel)
  backend "s3" {
    key                         = "preview/vercel/terraform.tfstate"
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

# Jetons lus dans l'environnement : VERCEL_API_TOKEN, NEON_API_KEY.
provider "vercel" {
  team = var.vercel_team_id
}

provider "neon" {}
