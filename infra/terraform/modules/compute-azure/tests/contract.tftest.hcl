# Test du contrat commun des modules de calcul (INFRA.md, section 6), sans identifiants :
# le fournisseur est simulé. Les mêmes assertions existent pour chaque module de calcul.
#   tofu -chdir=infra/terraform/modules/compute-azure test

mock_provider "azurerm" {
  mock_resource "azurerm_public_ip" {
    defaults = { ip_address = "203.0.113.20" }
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
    condition     = output.provider_name == "azure"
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

  # Propre à Azure.

  assert {
    condition     = output.app_public_ipv6 == null && output.bootstrap_user == "lhadmin"
    error_message = "Pas d'IPv6 en v1 ; premier passage avec l'administrateur créé par Terraform."
  }

  assert {
    condition     = azurerm_virtual_machine_data_disk_attachment.pgdata[0].lun == 0
    error_message = "Le disque de données doit être au LUN 0 (chemin db_data_device)."
  }

  assert {
    condition     = length(azurerm_management_lock.protect) == 0
    error_message = "Pas de verrou sans protect."
  }
}

run "sans_vm_postgresql" {
  command = apply

  variables {
    environment      = "staging"
    create_db_server = false
    protect          = true
  }

  assert {
    condition     = length(output.inventory.all.children.db.hosts) == 0 && output.db_private_ip == null && output.db_data_device == null
    error_message = "Sans VM PostgreSQL, le groupe db est vide et les sorties PostgreSQL sont nulles."
  }

  assert {
    condition     = output.inventory.all.vars.lh_environment == "staging"
    error_message = "lh_environment doit valoir l'environnement."
  }

  assert {
    condition     = length(azurerm_management_lock.protect) == 1
    error_message = "protect doit poser un verrou CanNotDelete sur le groupe de ressources."
  }
}

run "ssh_ipv4_uniquement" {
  command = plan

  variables {
    ssh_allowed_cidrs = ["203.0.113.10/32", "2001:db8::/32"]
  }

  assert {
    condition = alltrue([
      for rule in azurerm_network_security_group.vm["app"].security_rule :
      rule.source_address_prefix == "203.0.113.10/32" if rule.name == "allow-ssh"
    ])
    error_message = "Seules les adresses IPv4 doivent être reprises dans la règle SSH."
  }
}
