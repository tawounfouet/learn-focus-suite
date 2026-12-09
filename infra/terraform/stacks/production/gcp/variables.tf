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
  description = "Région GCP."
  type        = string
  default     = "europe-west9"
}

variable "app_size" {
  description = "Taille de la VM applicative (small, medium)."
  type        = string
  default     = "small"
}

variable "db_size" {
  description = "Taille de la VM PostgreSQL (small, medium)."
  type        = string
  default     = "medium"
}

variable "db_disk_gb" {
  description = "Taille du disque de données PostgreSQL, en Go."
  type        = number
  default     = 40
}

variable "project_id" {
  description = "Projet GCP de l'environnement."
  type        = string
}
