variable "variant" {
  description = "Variante essayée : <moteur>-<proxy> (docker-nginx, systemd-caddy, systemd-nginx…)."
  type        = string

  validation {
    condition     = can(regex("^(docker|systemd)-(caddy|nginx)$", var.variant))
    error_message = "Variante attendue : (docker|systemd)-(caddy|nginx)."
  }
}

variable "ssh_public_key" {
  description = "Clé publique SSH, propre à l'exécution."
  type        = string
}

variable "ssh_allowed_cidrs" {
  description = "Adresses autorisées en SSH : celle du runner."
  type        = list(string)
}

variable "location" {
  description = "Centre de données Hetzner."
  type        = string
  default     = "fsn1"
}
