"""Ancien nom du worker, gardé pour les déploiements existants : voir `app.scripts.worker`."""

import asyncio

from app.scripts.worker import main

if __name__ == "__main__":
    asyncio.run(main())
