terraform {
  required_version = ">= 1.10"

  required_providers {
    gcp = {
      source  = "hashicorp/google"
      version = ">= 7.0, < 9.0"
    }
  }

  # État dans R2 (API S3). Compartiment et point d'accès : infra/terraform/backend.hcl
  #   tofu init -backend-config=../../../backend.hcl   (ou make init)
  backend "s3" {
    key                         = "production/gcp/terraform.tfstate"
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

# Identifiants GCP : `gcloud auth application-default login` ou, en CI, Workload Identity
# Federation (OIDC). Un projet GCP par environnement, conseillé.
provider "google" {
  project = var.project_id
  region  = var.location
}
