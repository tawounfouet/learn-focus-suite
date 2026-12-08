# Inventaire Ansible du contrat commun (INFRA.md, section 6). Chaque module de calcul
# l'utilise : la structure de l'inventaire est donc identique d'un fournisseur à l'autre.

terraform {
  required_version = ">= 1.10"
}

variable "environment" {
  description = "Environnement (staging, production, rehearsal)."
  type        = string
}

variable "provider_name" {
  description = "Fournisseur de calcul (hetzner, azure, aws, gcp, digitalocean)."
  type        = string

  validation {
    condition     = contains(["hetzner", "azure", "aws", "gcp", "digitalocean"], var.provider_name)
    error_message = "Fournisseur inconnu."
  }
}

variable "bootstrap_user" {
  description = "Utilisateur SSH du premier passage Ansible (root, ubuntu, lhadmin…)."
  type        = string
}

variable "private_cidr" {
  description = "Sous-réseau privé."
  type        = string
}

variable "app" {
  description = "VM applicative."
  type = object({
    name        = string
    public_ipv4 = string
    public_ipv6 = optional(string)
    private_ip  = string
  })
}

variable "db" {
  description = "VM PostgreSQL, nulle s'il n'y en a pas."
  type = object({
    name        = string
    public_ipv4 = string
    private_ip  = string
    data_device = string
  })
  default = null
}

locals {
  inventory = {
    all = {
      vars = {
        lh_environment = var.environment == "rehearsal" ? "staging" : var.environment
        infra_env      = var.environment
        infra_provider = var.provider_name
        bootstrap_user = var.bootstrap_user
        subnet_cidr    = var.private_cidr
        db_private_ip  = var.db == null ? null : var.db.private_ip
      }
      children = {
        app = {
          hosts = {
            (var.app.name) = {
              ansible_host = var.app.public_ipv4
              private_ip   = var.app.private_ip
            }
          }
        }
        db = {
          hosts = var.db == null ? {} : {
            (var.db.name) = {
              ansible_host   = var.db.public_ipv4
              private_ip     = var.db.private_ip
              pg_data_device = var.db.data_device
            }
          }
        }
      }
    }
  }
}

output "yaml" {
  description = "Inventaire Ansible (YAML)."
  value       = yamlencode(local.inventory)
}

output "data" {
  description = "Inventaire Ansible (objet), pour les tests de contrat."
  value       = local.inventory
}
