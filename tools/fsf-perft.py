"""Dev-only: generate reference perft counts for ChessForge variants with Fairy-Stockfish (pyffish).

Never shipped. Usage:  python -I tools/fsf-perft.py tests/fixtures/perft
Requires `pip install pyffish` in a separate virtualenv.
"""
import json, os, sys
import pyffish as sf

INI = """
[cf_amazon:chess]
queen = -
amazon = m
promotionPieceTypes = mrbn
startFen = rnbmkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBMKBNR w KQkq - 0 1

[cf_archbishop:chess]
queen = -
archbishop = a
promotionPieceTypes = arbn
startFen = rnbakbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBAKBNR w KQkq - 0 1

[cf_chancellor:chess]
queen = -
chancellor = c
promotionPieceTypes = crbn
startFen = rnbckbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBCKBNR w KQkq - 0 1
"""

TEMPLATES = [
    ("start", None, 4),
    ("kiwipete", "r3k2r/p1ppxpb1/bn2pnp1/3PN3/1p2P3/2N2X1p/PPPBBPPP/R3K2R w KQkq - 0 1", 3),
    ("promotion", "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/x4N2/Pp1P2PP/R2X1RK1 w kq - 0 1", 3),
    ("enpassant", "rnbxkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBXKBNR w KQkq f6 0 3", 3),
    ("hybrid-vs-king", "4k3/8/8/8/3X4/8/8/4K3 w - - 0 1", 4),
    ("checks", "r3k2r/8/8/4x3/8/8/8/R3K2R w KQkq - 0 1", 3),
]
VARIANTS = {"amazon": "m", "archbishop": "a", "chancellor": "c"}


def perft(variant, fen, depth):
    moves = sf.legal_moves(variant, fen, [])
    if depth == 1:
        return len(moves)
    return sum(perft(variant, sf.get_fen(variant, fen, [m]), depth - 1) for m in moves)


def main(out_dir):
    sf.load_variant_config(INI)
    for vid, letter in VARIANTS.items():
        variant = "cf_" + vid
        cases = []
        for name, tpl, depth in TEMPLATES:
            fen = sf.start_fen(variant) if tpl is None else tpl.replace("x", letter).replace("X", letter.upper())
            counts = [perft(variant, fen, d) for d in range(1, depth + 1)]
            cases.append({"name": name, "fen": fen, "counts": counts})
            print(vid, name, counts, flush=True)
        with open(os.path.join(out_dir, vid + ".json"), "w") as f:
            json.dump({"generator": "Fairy-Stockfish " + ".".join(map(str, sf.version())), "variant": vid, "cases": cases}, f, indent=2)


if __name__ == "__main__":
    main(sys.argv[1])
