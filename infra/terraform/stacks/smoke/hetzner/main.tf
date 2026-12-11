# VM temporaires du workflow Variantes (.github/workflows/variants.yml) : une paire app + base
# par variante (moteur, proxy), créée puis détruite dans la même exécution. Topologie de la
# production (PostgreSQL auto-géré), plus petites tailles, aucune protection.
module "compute" {
  source = "../../../modules/compute-hetzner"

  environment       = "smoke-${var.variant}"
  location          = var.location
  ssh_public_key    = var.ssh_public_key
  ssh_allowed_cidrs = var.ssh_allowed_cidrs
  app_size          = "small"
  create_db_server  = true
  db_size           = "small"
  db_disk_gb        = 10
  protect           = false
}
