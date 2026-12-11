# Entrées du contrat commun des modules de calcul (INFRA.md, section 6).

variable "environment" {
  description = "Environnement (staging, production, rehearsal)."
  type        = string
}

variable "location" {
  description = "Région AWS ; doit être celle du fournisseur de la racine (provider aws)."
  type        = string
  default     = "eu-west-3"
}

variable "ssh_public_key" {
  description = "Clé publique SSH de déploiement (Ansible, CI)."
  type        = string
}

variable "ssh_allowed_cidrs" {
  description = "Adresses autorisées en SSH (seules les IPv4 sont reprises : pas d'IPv6 chez AWS en v1)."
  type        = list(string)
  default     = ["0.0.0.0/0", "::/0"]
}

variable "app_size" {
  description = "Taille de la VM applicative : small (2 vCPU, 4 Go) ou medium (4 vCPU, 8 Go)."
  type        = string
  default     = "small"

  validation {
    condition     = contains(["small", "medium"], var.app_size)
    error_message = "app_size vaut small ou medium."
  }
}

variable "create_db_server" {
  description = "Créer une VM PostgreSQL dédiée (production, rehearsal)."
  type        = bool
  default     = false
}

variable "db_size" {
  description = "Taille de la VM PostgreSQL : small ou medium."
  type        = string
  default     = "medium"

  validation {
    condition     = contains(["small", "medium"], var.db_size)
    error_message = "db_size vaut small ou medium."
  }
}

variable "db_disk_gb" {
  description = "Taille du disque de données PostgreSQL, en Go."
  type        = number
  default     = 40
}

variable "protect" {
  description = "Protection contre la résiliation des instances (disable_api_termination)."
  type        = bool
  default     = false
}

# Propres à AWS.

variable "network_cidr" {
  description = "Plage du VPC."
  type        = string
  default     = "10.0.0.0/16"
}

variable "subnet_cidr" {
  description = "Sous-réseau des VM."
  type        = string
  default     = "10.0.1.0/24"
}
