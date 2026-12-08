terraform {
  required_version = ">= 1.10"

  required_providers {
    hcloud = {
      source  = "hetznercloud/hcloud"
      version = ">= 1.50, < 2.0"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }

  # État dans un compartiment R2 (API S3). Le point d'accès et le compartiment
  # sont fournis par backend.hcl (voir backend.hcl.example) :
  #   tofu init -backend-config=backend.hcl
  backend "s3" {
    key                         = "production/terraform.tfstate"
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

# Jetons lus dans l'environnement : HCLOUD_TOKEN, CLOUDFLARE_API_TOKEN.
provider "hcloud" {}
provider "cloudflare" {}
