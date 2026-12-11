terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # État dans R2 (API S3). Compartiment et point d'accès : infra/terraform/backend.hcl
  #   tofu init -backend-config=../../../backend.hcl   (ou make init)
  backend "s3" {
    key                         = "production/aws/terraform.tfstate"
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

# Identifiants AWS : profil local (AWS_PROFILE) ou, en CI, rôle assumé par OIDC.
# Ne pas exporter ici les clés R2 de l'état : elles sont dans backend.hcl.
provider "aws" {
  region = var.location

  default_tags {
    tags = {
      project    = "learnhub"
      managed-by = "terraform"
    }
  }
}
