#!/usr/bin/env python3
"""Build the server-side FunyMuny quiz shards from licensed sources."""
import html
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "api" / "_lib" / "quiz-shards"
HOUSE = ROOT / "api" / "_lib" / "quiz-bank.js"

CATEGORIES = [
    "money", "crypto", "animals", "movies", "history", "science",
    "geography", "sports", "music", "food", "space", "pop",
]

OPENTDB_MAP = {
    "General Knowledge": "pop",
    "Entertainment: Books": "pop",
    "Entertainment: Film": "movies",
    "Entertainment: Music": "music",
    "Entertainment: Musicals & Theatres": "music",
    "Entertainment: Television": "movies",
    "Entertainment: Video Games": "pop",
    "Entertainment: Board Games": "pop",
    "Science & Nature": "science",
    "Science: Computers": "science",
    "Science: Mathematics": "science",
    "Mythology": "history",
    "Sports": "sports",
    "Geography": "geography",
    "History": "history",
    "Politics": "history",
    "Art": "pop",
    "Celebrities": "pop",
    "Animals": "animals",
    "Vehicles": "pop",
    "Entertainment: Comics": "pop",
    "Science: Gadgets": "science",
    "Entertainment: Japanese Anime & Manga": "pop",
    "Entertainment: Cartoon & Animations": "movies",
}

SPACE_WORDS = re.compile(r"\b(planet|planets|moon|moons|star|stars|galaxy|galaxies|astronaut|orbit|solar system|nasa|comet|asteroid|nebula)\b", re.I)
STALE = re.compile(r"\b(current|currently|as of|to date|incumbent|this year|reigning)\b", re.I)
COUNTRY_NAMES = {
    "People's Republic of China": "China",
    "United States of America": "United States",
    "United Kingdom": "United Kingdom",
    "Russian Federation": "Russia",
    "Republic of Korea": "South Korea",
    "Democratic People's Republic of Korea": "North Korea",
    "Czech Republic": "Czechia",
}


def decode(value):
    text = html.unescape(urllib_unquote(str(value or "")))
    text = unicodedata.normalize("NFKC", text)
    return re.sub(r"\s+", " ", text).strip()


def urllib_unquote(value):
    from urllib.parse import unquote
    return unquote(value)


def norm(value):
    text = decode(value).lower()
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def tokens(value):
    return set(norm(value).split())


def near_duplicate(a, b):
    if not a or not b:
        return False
    if a == b:
        return True
    left, right = tokens(a), tokens(b)
    if not left or not right:
        return False
    overlap = len(left & right) / len(left | right)
    return overlap >= 0.92 and abs(len(left) - len(right)) <= 2


def valid(question):
    choices = question["choices"]
    if len(choices) < 2 or len(set(norm(choice) for choice in choices)) != len(choices):
        return False
    if not isinstance(question["answer"], int) or not (0 <= question["answer"] < len(choices)):
        return False
    if len(question["q"]) < 12 or len(question["q"]) > 240:
        return False
    if STALE.search(question["q"]):
        return False
    if any(len(choice) < 1 or len(choice) > 120 for choice in choices):
        return False
    return True


def add(bank, seen, question):
    question["q"] = decode(question["q"])
    question["choices"] = [decode(choice) for choice in question["choices"]]
    question["fact"] = decode(question.get("fact") or f"The right answer is {question['choices'][question['answer']]}.")
    question["difficulty"] = question.get("difficulty") if question.get("difficulty") in {"easy", "medium", "hard"} else "medium"
    question["image"] = f"/quiz/{question['category']}.svg"
    if question["category"] not in CATEGORIES or not valid(question):
        return False
    key = norm(question["q"])
    exact = seen.setdefault("exact", set())
    if key in exact:
        return False
    buckets = seen.setdefault("near", {})
    bucket = buckets.setdefault(key[:10], [])
    if any(near_duplicate(key, prev) for prev in bucket):
        return False
    exact.add(key)
    bucket.append(key)
    bank.append(question)
    return True


def load_house():
    text = HOUSE.read_text()
    match = re.search(r"export const QUESTIONS = (\[[\s\S]*?\n\]);", text)
    if not match:
        raise SystemExit("Could not read house questions")
    return json.loads(match.group(1))


def rotate(choices, correct, seed):
    ordered = [correct, *[choice for choice in choices if choice != correct]]
    rot = seed % len(ordered)
    ordered = ordered[rot:] + ordered[:rot]
    return ordered, ordered.index(correct)


def opentdb_rows(path, prefix):
    if not path.exists():
        return []
    rows = json.loads(path.read_text())
    out = []
    for index, item in enumerate(rows):
        category_name = decode(item.get("category"))
        category = OPENTDB_MAP.get(category_name)
        if not category:
            continue
        question = decode(item.get("question"))
        correct = decode(item.get("correct_answer"))
        wrong = [decode(choice) for choice in item.get("incorrect_answers") or []]
        kind = decode(item.get("type"))
        if kind == "boolean":
            choices = ["True", "False"]
            if correct not in choices:
                continue
            answer = choices.index(correct)
        elif kind == "multiple" and len(wrong) == 3:
            choices, answer = rotate(wrong, correct, index + len(question))
        else:
            continue
        if category == "science" and SPACE_WORDS.search(question):
            category = "space"
        out.append({
            "id": f"{prefix}-{index+1:05d}",
            "category": category,
            "difficulty": decode(item.get("difficulty")) or "medium",
            "q": question,
            "choices": choices,
            "answer": answer,
            "fact": f"{correct} is the correct choice for this question.",
            "source": "Open Trivia Database",
            "license": "CC BY-SA 4.0",
        })
    return out


def wikidata_questions():
    questions = []
    countries_path = Path("/tmp/wikidata/countries.json")
    cities_path = Path("/tmp/wikidata/cities.json")
    elements_path = Path("/tmp/wikidata/elements.json")
    countries = {}
    if countries_path.exists():
        for row in json.loads(countries_path.read_text())["results"]["bindings"]:
            name = COUNTRY_NAMES.get(decode(row.get("countryLabel", {}).get("value")), decode(row.get("countryLabel", {}).get("value")))
            capital = decode(row.get("capitalLabel", {}).get("value"))
            continent = decode(row.get("continentLabel", {}).get("value"))
            currency = decode(row.get("currencyLabel", {}).get("value"))
            if not name or name.startswith("Q") or not capital or capital.startswith("Q"):
                continue
            entry = countries.setdefault(name, {"capitals": set(), "continents": set(), "currencies": set()})
            entry["capitals"].add(capital)
            if continent and not continent.startswith("Q"):
                entry["continents"].add(continent)
            if currency and not currency.startswith("Q"):
                entry["currencies"].add(currency)
    names = sorted(countries)
    for index, name in enumerate(names):
        info = countries[name]
        if len(info["capitals"]) != 1:
            continue
        capital = next(iter(info["capitals"]))
        wrong_caps = [next(iter(countries[other]["capitals"])) for other in names[index + 1:index + 8] if len(countries[other]["capitals"]) == 1 and next(iter(countries[other]["capitals"])) != capital][:3]
        if len(wrong_caps) == 3:
            choices, answer = rotate(wrong_caps, capital, index)
            questions.append({
                "id": f"wd-capital-{index+1:04d}",
                "category": "geography",
                "difficulty": "easy" if index < 40 else "medium",
                "q": f"What is the capital of {name}?",
                "choices": choices,
                "answer": answer,
                "fact": f"{capital} is the capital of {name}.",
                "source": "Wikidata",
                "license": "CC0",
            })
            wrong_countries = [other for other in names[index + 2:index + 12] if other != name][:3]
            if len(wrong_countries) == 3:
                choices, answer = rotate(wrong_countries, name, index + 1)
                questions.append({
                    "id": f"wd-capital-of-{index+1:04d}",
                    "category": "geography",
                    "difficulty": "medium",
                    "q": f"{capital} is the capital of which country?",
                    "choices": choices,
                    "answer": answer,
                    "fact": f"{capital} is the capital of {name}.",
                    "source": "Wikidata",
                    "license": "CC0",
                })
        if len(info["continents"]) == 1:
            continent = next(iter(info["continents"]))
            options = ["Africa", "Asia", "Europe", "North America", "South America", "Oceania"]
            wrong = [item for item in options if item != continent][:3]
            if continent in options and len(wrong) == 3:
                choices, answer = rotate(wrong, continent, index + 3)
                questions.append({
                    "id": f"wd-continent-{index+1:04d}",
                    "category": "geography",
                    "difficulty": "easy",
                    "q": f"On which continent is {name}?",
                    "choices": choices,
                    "answer": answer,
                    "fact": f"{name} is in {continent}.",
                    "source": "Wikidata",
                    "license": "CC0",
                })
        if len(info["currencies"]) == 1:
            currency = next(iter(info["currencies"]))
            wrong = []
            for other in names:
                if other == name or len(countries[other]["currencies"]) != 1:
                    continue
                candidate = next(iter(countries[other]["currencies"]))
                if candidate != currency and candidate not in wrong:
                    wrong.append(candidate)
                if len(wrong) == 3:
                    break
            if len(wrong) == 3 and len(currency) < 40:
                choices, answer = rotate(wrong, currency, index + 5)
                questions.append({
                    "id": f"wd-currency-{index+1:04d}",
                    "category": "money",
                    "difficulty": "medium",
                    "q": f"What is the currency of {name}?",
                    "choices": choices,
                    "answer": answer,
                    "fact": f"{name} uses the {currency}.",
                    "source": "Wikidata",
                    "license": "CC0",
                })

    if cities_path.exists():
        city_rows = []
        seen_city = {}
        for row in json.loads(cities_path.read_text())["results"]["bindings"]:
            city = decode(row.get("cityLabel", {}).get("value"))
            country = COUNTRY_NAMES.get(decode(row.get("countryLabel", {}).get("value")), decode(row.get("countryLabel", {}).get("value")))
            if not city or city.startswith("Q") or not country or country.startswith("Q"):
                continue
            seen_city.setdefault(city, set()).add(country)
            city_rows.append((city, country))
        unique = [(city, next(iter(countries_set))) for city, countries_set in seen_city.items() if len(countries_set) == 1]
        country_pool = sorted({country for _, country in unique})
        for index, (city, country) in enumerate(unique):
            wrong = [item for item in country_pool if item != country][index % max(1, len(country_pool) - 3):][:3]
            if len(wrong) < 3:
                wrong = [item for item in country_pool if item != country][:3]
            if len(wrong) < 3:
                continue
            choices, answer = rotate(wrong, country, index)
            questions.append({
                "id": f"wd-city-{index+1:04d}",
                "category": "geography",
                "difficulty": "medium",
                "q": f"In which country is the city of {city}?",
                "choices": choices,
                "answer": answer,
                "fact": f"{city} is in {country}.",
                "source": "Wikidata",
                "license": "CC0",
            })

    if elements_path.exists():
        elements = []
        for row in json.loads(elements_path.read_text())["results"]["bindings"]:
            name = decode(row.get("elementLabel", {}).get("value"))
            symbol = decode(row.get("symbol", {}).get("value"))
            try:
                number = int(float(row.get("number", {}).get("value")))
            except (TypeError, ValueError):
                continue
            if number < 1 or number > 118 or not name or name.lower().startswith("un") or not symbol or symbol.startswith("Q"):
                continue
            elements.append((number, name, symbol))
        elements = sorted({item[0]: item for item in elements}.values())
        for index, (number, name, symbol) in enumerate(elements):
            others = [elements[(index + step) % len(elements)] for step in (1, 2, 3)]
            choices, answer = rotate([item[2] for item in others], symbol, index)
            questions.append({
                "id": f"wd-symbol-{number:03d}",
                "category": "science",
                "difficulty": "easy" if number <= 20 else "medium",
                "q": f"What is the chemical symbol for {name}?",
                "choices": choices,
                "answer": answer,
                "fact": f"{name} is element {number}, and its symbol is {symbol}.",
                "source": "Wikidata",
                "license": "CC0",
            })
            choices, answer = rotate([item[1] for item in others], name, index + 1)
            questions.append({
                "id": f"wd-element-{number:03d}",
                "category": "science",
                "difficulty": "medium",
                "q": f"Which element has the chemical symbol {symbol}?",
                "choices": choices,
                "answer": answer,
                "fact": f"The symbol {symbol} stands for {name}.",
                "source": "Wikidata",
                "license": "CC0",
            })
            choices, answer = rotate([str(item[0]) for item in others], str(number), index + 2)
            questions.append({
                "id": f"wd-number-{number:03d}",
                "category": "science",
                "difficulty": "hard",
                "q": f"What is the atomic number of {name}?",
                "choices": choices,
                "answer": answer,
                "fact": f"{name} has atomic number {number}.",
                "source": "Wikidata",
                "license": "CC0",
            })

    def place_questions(path, kind, prompt):
        if not path.exists():
            return
        rows = {}
        for row in json.loads(path.read_text())["results"]["bindings"]:
            item = decode(row.get("itemLabel", {}).get("value"))
            raw_countries = decode(row.get("countries", {}).get("value") or row.get("countryLabel", {}).get("value"))
            countries_found = [COUNTRY_NAMES.get(part.strip(), part.strip()) for part in raw_countries.split("|") if part.strip()]
            if not item or item.startswith("Q") or len(countries_found) != 1:
                continue
            country = countries_found[0]
            if not country or country.startswith("Q"):
                continue
            rows.setdefault(item, set()).add(country)
        unique = [(item, next(iter(countries_set))) for item, countries_set in rows.items() if len(countries_set) == 1]
        pool = sorted({country for _, country in unique})
        for index, (item, country) in enumerate(unique):
            wrong = [other for other in pool if other != country]
            if len(wrong) < 3:
                continue
            start = index % max(1, len(wrong) - 2)
            picks = (wrong[start:] + wrong[:start])[:3]
            choices, answer = rotate(picks, country, index)
            questions.append({
                "id": f"wd-{kind}-{index+1:04d}",
                "category": "geography",
                "difficulty": "hard",
                "q": prompt.format(item=item),
                "choices": choices,
                "answer": answer,
                "fact": f"{item} is in {country}.",
                "source": "Wikidata",
                "license": "CC0",
            })

    # Mountains and rivers are left out unless a later import can prove a single country.
    # A border feature with only one country listed would make a false question.

    planets = [
        ("Mercury", "the closest planet to the Sun"),
        ("Venus", "the hottest planet"),
        ("Earth", "the planet with one large moon that people live on"),
        ("Mars", "the planet called the Red Planet"),
        ("Jupiter", "the largest planet"),
        ("Saturn", "the planet best known for its bright rings"),
        ("Uranus", "the ice giant that spins on its side"),
        ("Neptune", "the farthest planet from the Sun"),
    ]
    for index, (name, clue) in enumerate(planets):
        wrong = [planets[(index + step) % len(planets)][0] for step in (1, 2, 3)]
        choices, answer = rotate(wrong, name, index)
        questions.append({
            "id": f"house-planet-{index+1}",
            "category": "space",
            "difficulty": "easy",
            "q": f"Which planet is {clue}?",
            "choices": choices,
            "answer": answer,
            "fact": f"{name} is {clue}.",
            "source": "FunyMuny original",
            "license": "Original FunyMuny question",
        })
    return questions


def originals():
    rows = []
    for path in (Path("/tmp/opentdb/originals.json"), Path("/tmp/opentdb/more-originals.json")):
        if path.exists():
            rows.extend(json.loads(path.read_text()))
    if not rows:
        return []
    for row in rows:
        row["license"] = "Original FunyMuny question"
        row["source"] = "FunyMuny original"
    return rows


def main():
    bank = []
    seen = {}
    house = load_house()
    for item in house:
        add(bank, seen, {
            **item,
            "fact": item.get("fact") or f"{item['choices'][item['answer']]} is the correct choice for this question.",
            "source": "FunyMuny original",
            "license": "Original FunyMuny question",
        })
    for item in originals():
        add(bank, seen, item)
    for item in wikidata_questions():
        add(bank, seen, item)
    raw_paths = [("opentdb-mc", Path("/tmp/opentdb/raw.json")), ("opentdb-tf", Path("/tmp/opentdb/boolean.json"))]
    opentdb_count = 0
    for prefix, path in raw_paths:
        for item in opentdb_rows(path, prefix):
            if add(bank, seen, item):
                opentdb_count += 1
    ids = [item["id"] for item in bank]
    if len(ids) != len(set(ids)):
        raise SystemExit("Duplicate question ids")

    OUT.mkdir(parents=True, exist_ok=True)
    counts = {}
    for category in CATEGORIES:
        shard = [item for item in bank if item["category"] == category]
        counts[category] = len(shard)
        (OUT / f"{category}.json").write_text(json.dumps({"category": category, "questions": shard}, ensure_ascii=False))
    summary = {
        "total": len(bank),
        "counts": counts,
        "opentdbKept": opentdb_count,
        "sources": [
            "Open Trivia Database, CC BY-SA 4.0, https://opentdb.com/",
            "Wikidata facts, CC0, https://www.wikidata.org/",
            "Original FunyMuny questions",
        ],
    }
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
