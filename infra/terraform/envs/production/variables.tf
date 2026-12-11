variable "domain" {
  description = "Domaine principal (zone Cloudflare), ex. learnhub.fr."
  type        = string
}

variable "subdomain" {
  description = "Sous-domaine de l'application."
  type        = string
  default     = "app"
}

variable "cloudflare_account_id" {
  description = "Identifiant du compte Cloudflare."
  type        = string
}

variable "cloudflare_zone_id" {
  description = "Identifiant de la zone DNS du domaine."
  type        = string
}

variable "ssh_public_key" {
  description = "Clé publique SSH de déploiement (Ansible, CI)."
  type        = string
}

variable "ssh_allowed_cidrs" {
  description = "Adresses autorisées en SSH."
  type        = list(string)
  default     = ["0.0.0.0/0", "::/0"]
}

variable "location" {
  description = "Centre de données Hetzner."
  type        = string
  default     = "fsn1"
}

variable "app_server_type" {
  description = "Type du VPS applicatif."
  type        = string
  default     = "cx23"
}

variable "db_server_type" {
  description = "Type du VPS PostgreSQL."
  type        = string
  default     = "cx33"
}

variable "db_volume_size" {
  description = "Taille du volume des données PostgreSQL, en Go."
  type        = number
  default     = 40
}
