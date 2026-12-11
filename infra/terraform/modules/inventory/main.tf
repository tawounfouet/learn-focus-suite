# Inventaire Ansible du contrat commun (INFRA.md, section 6). Chaque module de calcul
# l'utilise : la structure de l'inventaire est donc identique d'un fournisseur à l'autre.

terraform {
  required_version = ">= 1.10"
}

variable "environment" {
  description = "Environnement (staging, production, rehearsal, smoke-<variante>)."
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
  p = var.provider_name

  # Noms d'hôte Ansible : <environnement>-<fournisseur>-<rôle>. Ils restent distincts quand
  # deux inventaires du même environnement sont chargés ensemble (bascule, migrate.yml).
  app_host = "${var.environment}-${local.p}-app"
  db_host  = "${var.environment}-${local.p}-db"

  # Les variables propres au fournisseur sont portées par le groupe du fournisseur (et non
  # par « all ») : chargés ensemble, deux inventaires ne s'écrasent pas.
  inventory = {
    all = {
      vars = {
        # Répétition de bascule et VM temporaires du workflow Variantes : l'API s'y comporte
        # comme en recette.
        lh_environment = (var.environment == "rehearsal" || startswith(var.environment, "smoke-")) ? "staging" : var.environment
        infra_env      = var.environment
      }
      children = {
        (local.p) = {
          vars = {
            infra_provider = local.p
            bootstrap_user = var.bootstrap_user
            subnet_cidr    = var.private_cidr
            db_private_ip  = var.db == null ? null : var.db.private_ip
          }
          children = {
            "${local.p}_app" = {
              hosts = {
                (local.app_host) = {
                  ansible_host = var.app.public_ipv4
                  private_ip   = var.app.private_ip
                  vm_name      = var.app.name
                }
              }
            }
            "${local.p}_db" = {
              hosts = var.db == null ? {} : {
                (local.db_host) = {
                  ansible_host   = var.db.public_ipv4
                  private_ip     = var.db.private_ip
                  vm_name        = var.db.name
                  pg_data_device = var.db.data_device
                }
              }
            }
          }
        }
        # Groupes par rôle, communs à tous les fournisseurs : ceux qu'utilisent les playbooks.
        app = { children = { "${local.p}_app" = {} } }
        db  = { children = { "${local.p}_db" = {} } }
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
