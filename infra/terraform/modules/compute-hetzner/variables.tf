# Entrées du contrat commun des modules de calcul (INFRA.md, section 6).

variable "environment" {
  description = "Environnement (staging, production, rehearsal)."
  type        = string
}

variable "location" {
  description = "Centre de données Hetzner (fsn1, nbg1, hel1)."
  type        = string
  default     = "fsn1"
}

variable "ssh_public_key" {
  description = "Clé publique SSH de déploiement (Ansible, CI)."
  type        = string
}

variable "ssh_allowed_cidrs" {
  description = "Adresses autorisées en SSH. Restreindre dès que possible (adresse fixe, bastion)."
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
  description = "Protéger VM et disque contre la suppression et la reconstruction."
  type        = bool
  default     = false
}

# Propres à Hetzner (valeurs par défaut adaptées à tous les environnements).

variable "network_zone" {
  description = "Zone réseau Hetzner correspondant à la localisation."
  type        = string
  default     = "eu-central"
}

variable "network_cidr" {
  description = "Plage du réseau privé."
  type        = string
  default     = "10.0.0.0/16"
}

variable "subnet_cidr" {
  description = "Sous-réseau privé des VM."
  type        = string
  default     = "10.0.1.0/24"
}

variable "image" {
  description = "Image système."
  type        = string
  default     = "ubuntu-24.04"
}
