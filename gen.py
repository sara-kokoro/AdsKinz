import asyncio
from pyrogram import Client

API_ID = 35153062  # Remplace par ton API_ID (my.telegram.org)
API_HASH = "40679f449bb1e4afa28836490d9410df"  # Remplace par ton API_HASH


async def main() -> None:
    async with Client(
        name="adskinz_session",
        api_id=API_ID,
        api_hash=API_HASH,
        in_memory=True,
    ) as app:
        me = await app.get_me()
        session_string = await app.export_session_string()

        print(f"Connecté en tant que : {me.first_name} (@{me.username} / id={me.id})")
        print("\n=== NOUVELLE SESSION STRING (à copier dans ton .env / Koyeb) ===")
        print(session_string)
        print("===============================================================")


if __name__ == "__main__":
    asyncio.run(main())
