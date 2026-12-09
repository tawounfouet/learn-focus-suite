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
  description = "Région Azure (décision D2)."
  type        = string
  default     = "francecentral"
}

variable "app_size" {
  description = "Taille de la VM applicative (small, medium)."
  type        = string
  default     = "small"
}
