"""Texture plates, source cells and bind-pose dimensions of the Kestrel cast."""

from pathlib import Path

root = Path(__file__).resolve().parents[2] / "public/art"
names = ["Skitter", "Ravager", "Spitter", "Luna", "Behemoth", "Vanguard"]
dorsal = {
    "Skitter": (0, 0, 626, 608),
    "Ravager": (626, 0, 1254, 607),
    "Spitter": (0, 610, 635, 1254),
    "Behemoth": (643, 581, 1254, 1254),
}
cells = {
    "Vanguard": ("eva", (0, 0, 519, 1024)),
    "Ravager": ("swarm", (627, 0, 1254, 574)),
    "Skitter": ("swarm", (0, 0, 626, 584)),
    "Spitter": ("swarm", (0, 590, 610, 1254)),
    "Behemoth": ("swarm", (610, 574, 1254, 1254)),
    "Luna": ("luna", (0, 0, 2000, 2000)),
}
