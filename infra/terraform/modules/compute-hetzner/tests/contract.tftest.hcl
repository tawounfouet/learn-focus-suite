# Test du contrat commun des modules de calcul (INFRA.md, section 6), sans identifiants :
# le fournisseur est simulé. Les mêmes assertions existent pour chaque module de calcul.
#   tofu -chdir=infra/terraform/modules/compute-hetzner test

# Les identifiants Hetzner sont numériques : valeurs simulées fixées en conséquence.
mock_provider "hcloud" {
  mock_resource "hcloud_ssh_key" {
    defaults = { id = "11" }
  }
  mock_resource "hcloud_network" {
    defaults = { id = "12" }
  }
  mock_resource "hcloud_firewall" {
    defaults = { id = "13" }
  }
  mock_resource "hcloud_server" {
    defaults = { id = "14", ipv4_address = "203.0.113.14", ipv6_address = "2001:db8::14" }
  }
  mock_resource "hcloud_volume" {
    defaults = { id = "15" }
  }
}

variables {
  environment    = "rehearsal"
  ssh_public_key = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITestKeyOnlyForContractTests contract@test"
}

run "avec_vm_postgresql" {
  command = apply

  variables {
    create_db_server = true
  }

  assert {
    condition     = output.provider_name == "hetzner"
    error_message = "provider_name doit valoir le nom du fournisseur."
  }

  assert {
    condition = (
      join(",", sort(keys(output.inventory.all.vars))) ==
      "bootstrap_user,db_private_ip,infra_env,infra_provider,lh_environment,subnet_cidr"
    )
    error_message = "Variables d'inventaire différentes du contrat."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.children))) == "app,db"
    error_message = "Groupes d'inventaire différents du contrat (app, db)."
  }

  assert {
    condition     = length(output.inventory.all.children.app.hosts) == 1 && length(output.inventory.all.children.db.hosts) == 1
    error_message = "Une VM applicative et une VM PostgreSQL attendues."
  }

  assert {
    condition = alltrue([
      for host in values(output.inventory.all.children.db.hosts) :
      join(",", sort(keys(host))) == "ansible_host,pg_data_device,private_ip" && startswith(host.pg_data_device, "/dev/disk/")
    ])
    error_message = "La VM PostgreSQL doit exposer ansible_host, private_ip et un pg_data_device stable (/dev/disk/…)."
  }

  assert {
    condition     = output.inventory.all.vars.lh_environment == "staging" && output.inventory.all.vars.infra_env == "rehearsal"
    error_message = "rehearsal doit tourner avec LH_ENVIRONMENT=staging."
  }

  assert {
    condition     = output.db_private_ip != null && output.db_data_device != null && output.bootstrap_user != ""
    error_message = "Sorties PostgreSQL et bootstrap_user attendues."
  }
}

run "sans_vm_postgresql" {
  command = apply

  variables {
    environment      = "staging"
    create_db_server = false
  }

  assert {
    condition     = length(output.inventory.all.children.db.hosts) == 0 && output.db_private_ip == null && output.db_data_device == null
    error_message = "Sans VM PostgreSQL, le groupe db est vide et les sorties PostgreSQL sont nulles."
  }

  assert {
    condition     = output.inventory.all.vars.lh_environment == "staging"
    error_message = "lh_environment doit valoir l'environnement."
  }
}
