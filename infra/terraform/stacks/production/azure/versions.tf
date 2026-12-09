terraform {
  required_version = ">= 1.10"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
  }

  # État dans R2 (API S3). Compartiment et point d'accès : infra/terraform/backend.hcl
  #   tofu init -backend-config=../../../backend.hcl   (ou make init)
  backend "s3" {
    key                         = "production/azure/terraform.tfstate"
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

# Identifiants lus dans l'environnement : ARM_SUBSCRIPTION_ID, ARM_TENANT_ID, ARM_CLIENT_ID,
# et ARM_USE_OIDC=true en CI (identité fédérée GitHub, sans secret) ; en local, `az login`.
provider "azurerm" {
  features {}
}
