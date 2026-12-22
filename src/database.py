import os
import psycopg


def get_connection():
    return psycopg.connect(
        host=os.getenv("DB_HOST","localhost"),
        port=5432,
        dbname=("dota_analytics"),
        user=os.getenv("DB_USER", "postgres"),
        password=os.environ["DB_PASSWORD"]
    )