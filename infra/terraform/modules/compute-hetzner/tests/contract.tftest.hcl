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
  environment = "rehearsal"
  # Clé publique ed25519 aléatoire, sans clé privée : seul son format compte (vérifié par Azure).
  ssh_public_key = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIJV2+aBiGs8PLsM+yhU47Gd96mFOEjT2jmCT6/k2xVl contract@test"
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
    condition     = join(",", sort(keys(output.inventory.all.vars))) == "infra_env,lh_environment"
    error_message = "Seules les variables communes à l'environnement vont dans all.vars."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.children))) == "app,db,hetzner"
    error_message = "Groupes attendus : app, db et le groupe du fournisseur."
  }

  assert {
    condition = (
      join(",", sort(keys(output.inventory.all.children["hetzner"].vars))) ==
      "bootstrap_user,db_private_ip,infra_provider,subnet_cidr"
    )
    error_message = "Variables du groupe du fournisseur différentes du contrat."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children.app.children)) == "hetzner_app" &&
      join(",", keys(output.inventory.all.children.db.children)) == "hetzner_db"
    )
    error_message = "Les groupes app et db doivent contenir les groupes du fournisseur."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children["hetzner"].children["hetzner_app"].hosts)) == "rehearsal-hetzner-app" &&
      join(",", keys(output.inventory.all.children["hetzner"].children["hetzner_db"].hosts)) == "rehearsal-hetzner-db"
    )
    error_message = "Noms d'hôte attendus : <environnement>-<fournisseur>-<rôle>."
  }

  assert {
    condition = alltrue([
      for host in values(output.inventory.all.children["hetzner"].children["hetzner_db"].hosts) :
      join(",", sort(keys(host))) == "ansible_host,pg_data_device,private_ip,vm_name" && startswith(host.pg_data_device, "/dev/disk/")
    ])
    error_message = "La VM PostgreSQL doit exposer ansible_host, private_ip, vm_name et un pg_data_device stable (/dev/disk/…)."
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
    condition = (
      length(output.inventory.all.children["hetzner"].children["hetzner_db"].hosts) == 0 &&
      output.db_private_ip == null && output.db_data_device == null
    )
    error_message = "Sans VM PostgreSQL, le groupe db est vide et les sorties PostgreSQL sont nulles."
  }

  assert {
    condition     = output.inventory.all.vars.lh_environment == "staging"
    error_message = "lh_environment doit valoir l'environnement."
  }
}

run "vm_temporaires_du_workflow_variantes" {
  command = apply

  variables {
    environment      = "smoke-systemd-nginx"
    create_db_server = true
  }

  assert {
    condition = (
      output.inventory.all.vars.lh_environment == "staging" &&
      output.inventory.all.vars.infra_env == "smoke-systemd-nginx" &&
      join(",", keys(output.inventory.all.children["hetzner"].children["hetzner_app"].hosts)) == "smoke-systemd-nginx-hetzner-app"
    )
    error_message = "smoke-<variante> doit tourner avec LH_ENVIRONMENT=staging."
  }
}
