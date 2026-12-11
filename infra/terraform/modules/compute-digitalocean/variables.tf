# Entrées du contrat commun des modules de calcul (INFRA.md, section 6).

variable "environment" {
  description = "Environnement (staging, production, rehearsal)."
  type        = string
}

variable "location" {
  description = "Région DigitalOcean."
  type        = string
  default     = "fra1"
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
  description = "Sans effet chez DigitalOcean (pas de protection des droplets par l'API) ; gardé pour le contrat."
  type        = bool
  default     = false
}

# Propres à DigitalOcean.

variable "subnet_cidr" {
  description = <<-EOT
    Plage du VPC. Elle doit être unique parmi les VPC du compte dans la région : changer
    la valeur par défaut si un autre VPC l'utilise déjà.
  EOT
  type        = string
  default     = "10.0.1.0/24"
}
