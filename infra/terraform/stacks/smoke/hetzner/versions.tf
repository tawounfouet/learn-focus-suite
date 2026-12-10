terraform {
  required_version = ">= 1.10"

  required_providers {
    hcloud = {
      source  = "hetznercloud/hcloud"
      version = ">= 1.50, < 2.0"
    }
  }

  # État dans R2, une clé par variante (workflow Variantes) :
  #   tofu init -backend-config=../../../backend.hcl -backend-config=key=smoke/<variante>/hetzner/terraform.tfstate
  # Une VM oubliée se retrouve ainsi par son état et se détruit avec la même commande.
  backend "s3" {
    key                         = "smoke/hetzner/terraform.tfstate"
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

# Jeton lu dans l'environnement : HCLOUD_TOKEN.
provider "hcloud" {}
