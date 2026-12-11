# Entrées du contrat commun des modules de calcul (INFRA.md, section 6).

variable "environment" {
  description = "Environnement (staging, production, rehearsal)."
  type        = string
}

variable "location" {
  description = "Région Azure."
  type        = string
  default     = "francecentral"
}

variable "ssh_public_key" {
  description = "Clé publique SSH de déploiement (Ansible, CI)."
  type        = string
}

variable "ssh_allowed_cidrs" {
  description = "Adresses autorisées en SSH (seules les IPv4 sont reprises : pas d'IPv6 chez Azure en v1)."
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
  description = "Verrou CanNotDelete sur le groupe de ressources (demande le droit Microsoft.Authorization/locks)."
  type        = bool
  default     = false
}

# Propres à Azure.

variable "admin_username" {
  description = "Utilisateur administrateur créé sur les VM ; sert au premier passage Ansible, puis il est verrouillé."
  type        = string
  default     = "lhadmin"
}

variable "network_cidr" {
  description = "Plage du réseau virtuel."
  type        = string
  default     = "10.0.0.0/16"
}

variable "subnet_cidr" {
  description = "Sous-réseau des VM."
  type        = string
  default     = "10.0.1.0/24"
}

variable "data_disk_device" {
  description = <<-EOT
    Chemin stable du disque de données (LUN 0) sur la VM PostgreSQL, créé par les règles udev
    d'Azure. À confirmer au premier apply sur l'image Ubuntu 24.04 (INFRA_PLAN, étape 3) ;
    selon la version des outils Azure de l'image : /dev/disk/azure/scsi1/lun0 ou
    /dev/disk/azure/data/by-lun/0.
  EOT
  type        = string
  default     = "/dev/disk/azure/scsi1/lun0"
}
