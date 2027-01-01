# Development helpers. See DOCKER_DEV.md.
DC := docker compose

.PHONY: help env-check up down build logs ps migrate seed admin reset-admin-password psql redis-cli \
        shell-api shell-web reset-db add-api add-web rebuild-api rebuild-web clean

help:
	@grep -E '^[a-z-]+:.*?## ' $(MAKEFILE_LIST) | awk -F':.*?## ' '{printf "  %-12s %s\n", $$1, $$2}'

env-check:
	@test -f .env || { echo ".env not found. Run: cp .env.example .env"; exit 1; }

up: env-check ## Start all services in the background
	$(DC) up -d

down: ## Stop and remove containers (data volumes are kept)
	$(DC) down

build: env-check ## Build the api and web images
	$(DC) build

logs: ## Follow logs (optional: s=api)
	$(DC) logs -f $(s)

ps: ## Show service status
	$(DC) ps

migrate: ## Run prisma migrate dev (optional: name=add_users)
	$(DC) exec api npx prisma migrate dev $(if $(name),--name $(name))

seed: ## Run prisma db seed
	$(DC) exec api npx prisma db seed

admin: ## Create a platform admin (email=... name="..."; prints a password)
	@test -n "$(email)" -a -n "$(name)" || { echo 'Usage: make admin email=<email> name="<full name>"'; exit 1; }
	$(DC) exec api node dist/create-admin.js --email "$(email)" --name "$(name)"

reset-admin-password: ## Reset an existing dev platform admin password (email=...)
	@test -n "$$email" || { echo 'Usage: make reset-admin-password email=<email>'; exit 1; }
	$(DC) exec api node dist/reset-admin-password.js --email "$$email"

psql: ## Open psql in the postgres container
	$(DC) exec postgres sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

redis-cli: ## Open redis-cli in the redis container
	$(DC) exec redis redis-cli

shell-api: ## Shell in the api container
	$(DC) exec api bash

shell-web: ## Shell in the web container
	$(DC) exec web bash

reset-db: ## Drop all data and re-apply migrations (asks first)
	@read -p "This deletes ALL data in the dev database. Type 'yes' to continue: " ans; \
	  [ "$$ans" = "yes" ] || { echo "Aborted."; exit 1; }
	$(DC) exec api npx prisma migrate reset --force

# `npm install` already put the package in the node_modules volume; saving the
# lockfile as the install stamp stops docker-entrypoint.sh re-running `npm ci`
# on the next start.
add-api: ## Install a package in api (pkg=name, or pkg="-D name")
	@test -n "$(pkg)" || { echo 'Usage: make add-api pkg=<name> (or pkg="-D <name>")'; exit 1; }
	$(DC) exec api sh -c 'npm install $(pkg) && cp package-lock.json node_modules/.installed-package-lock.json'

add-web: ## Install a package in web (pkg=name, or pkg="-D name")
	@test -n "$(pkg)" || { echo 'Usage: make add-web pkg=<name> (or pkg="-D <name>")'; exit 1; }
	$(DC) exec web sh -c 'npm install $(pkg) && cp package-lock.json node_modules/.installed-package-lock.json'

# node_modules is a named volume, so it is only filled from the image when empty:
# remove it to get a fresh copy from the new image.
rebuild-api: env-check ## Rebuild api image and recreate its node_modules
	$(DC) build api
	$(DC) rm -sf api
	docker volume rm -f sanchara_api_node_modules
	$(DC) up -d --no-deps api

rebuild-web: env-check ## Rebuild web image and recreate its node_modules
	$(DC) build web
	$(DC) rm -sf web
	docker volume rm -f sanchara_web_node_modules
	$(DC) up -d --no-deps web
