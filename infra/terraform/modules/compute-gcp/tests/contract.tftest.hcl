# Test du contrat commun des modules de calcul (INFRA.md, section 6), sans identifiants :
# le fournisseur est simulé. Les mêmes assertions existent pour chaque module de calcul.
#   tofu -chdir=infra/terraform/modules/compute-gcp test

# Identifiants simulés au format GCP.
mock_provider "google" {
  mock_resource "google_compute_network" {
    defaults = { id = "projects/learnhub-test/global/networks/learnhub-test" }
  }
  mock_resource "google_compute_subnetwork" {
    defaults = { id = "projects/learnhub-test/regions/europe-west9/subnetworks/learnhub-test" }
  }
  mock_resource "google_compute_address" {
    defaults = { id = "projects/learnhub-test/regions/europe-west9/addresses/learnhub-test", address = "203.0.113.40" }
  }
  mock_resource "google_compute_instance" {
    defaults = { id = "projects/learnhub-test/zones/europe-west9-a/instances/learnhub-test" }
  }
  mock_resource "google_compute_disk" {
    defaults = { id = "projects/learnhub-test/zones/europe-west9-a/disks/learnhub-test" }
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
    condition     = output.provider_name == "gcp"
    error_message = "provider_name doit valoir le nom du fournisseur."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.vars))) == "infra_env,lh_environment"
    error_message = "Seules les variables communes à l'environnement vont dans all.vars."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.children))) == "app,db,gcp"
    error_message = "Groupes attendus : app, db et le groupe du fournisseur."
  }

  assert {
    condition = (
      join(",", sort(keys(output.inventory.all.children["gcp"].vars))) ==
      "bootstrap_user,db_private_ip,infra_provider,subnet_cidr"
    )
    error_message = "Variables du groupe du fournisseur différentes du contrat."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children.app.children)) == "gcp_app" &&
      join(",", keys(output.inventory.all.children.db.children)) == "gcp_db"
    )
    error_message = "Les groupes app et db doivent contenir les groupes du fournisseur."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children["gcp"].children["gcp_app"].hosts)) == "rehearsal-gcp-app" &&
      join(",", keys(output.inventory.all.children["gcp"].children["gcp_db"].hosts)) == "rehearsal-gcp-db"
    )
    error_message = "Noms d'hôte attendus : <environnement>-<fournisseur>-<rôle>."
  }

  assert {
    condition = alltrue([
      for host in values(output.inventory.all.children["gcp"].children["gcp_db"].hosts) :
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

  # Propre à GCP.

  assert {
    condition     = output.db_data_device == "/dev/disk/by-id/google-pgdata"
    error_message = "Chemin stable attendu : nom du disque attaché."
  }

  assert {
    condition     = output.bootstrap_user == "lhadmin" && output.app_public_ipv6 == null
    error_message = "Premier passage avec l'administrateur des métadonnées ; pas d'IPv6 en v1."
  }

  assert {
    condition     = google_compute_instance.vm["app"].metadata["enable-oslogin"] == "FALSE"
    error_message = "OS Login doit être désactivé pour que la clé des métadonnées serve."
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
      length(output.inventory.all.children["gcp"].children["gcp_db"].hosts) == 0 &&
      output.db_private_ip == null && output.db_data_device == null
    )
    error_message = "Sans VM PostgreSQL, le groupe db est vide et les sorties PostgreSQL sont nulles."
  }

  assert {
    condition     = output.inventory.all.vars.lh_environment == "staging"
    error_message = "lh_environment doit valoir l'environnement."
  }
}
