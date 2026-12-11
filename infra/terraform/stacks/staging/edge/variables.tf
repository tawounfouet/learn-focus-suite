variable "domain" {
  description = "Domaine principal (zone Cloudflare), ex. learnhub.fr."
  type        = string
}

variable "subdomain" {
  description = "Sous-domaine de l'environnement."
  type        = string
  default     = "recette"
}

variable "cloudflare_account_id" {
  description = "Identifiant du compte Cloudflare (R2, état Terraform)."
  type        = string
}

variable "cloudflare_zone_id" {
  description = "Identifiant de la zone DNS du domaine."
  type        = string
}

variable "active_provider" {
  description = "Fournisseur de calcul vers lequel pointe le domaine (INFRA.md, principe P6)."
  type        = string
  default     = "hetzner"

  validation {
    condition     = contains(["hetzner", "azure", "aws", "gcp", "digitalocean"], var.active_provider)
    error_message = "active_provider vaut hetzner, azure, aws, gcp ou digitalocean."
  }
}

variable "dns_ttl" {
  description = "Durée de vie DNS en secondes (1 : automatique). Mettre 60 la veille d'une bascule."
  type        = number
  default     = 1
}

variable "state_access_key" {
  description = "Identifiant de la clé S3 R2 du compartiment d'état (lecture de l'état du fournisseur actif)."
  type        = string
  sensitive   = true
}

variable "state_secret_key" {
  description = "Secret de la clé S3 R2 du compartiment d'état."
  type        = string
  sensitive   = true
}

variable "state_bucket" {
  description = "Compartiment R2 de l'état Terraform."
  type        = string
  default     = "learnhub-tfstate"
}

variable "neon_region" {
  description = "Région Neon (UE)."
  type        = string
  default     = "aws-eu-central-1"
}

variable "neon_org_id" {
  description = "Organisation Neon propriétaire du projet (obligatoire pour les comptes d'organisation)."
  type        = string
  default     = null
}
