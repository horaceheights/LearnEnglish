"""Words still missing from the Oxford A1/A2 list after all English A1 and A1+ lessons.
Usage: python gap_after_a1plus.py <repo> <outdir>  (writes still-missing.csv and words-now.csv)"""
import csv, json, re, sys, collections
from pathlib import Path
repo, out = Path(sys.argv[1]), Path(sys.argv[2])
EN_KEYS = {"prompt","audio_text","answer_audio_text","label","sentence","answer","text","expected_text","target_text","correct_answer","words","tiles","model_text","line","question","response","answer_text","cue_audio_text"}
def walk(n,k,acc):
    if isinstance(n,dict):
        for a,b in n.items(): walk(b,a,acc)
    elif isinstance(n,list):
        for b in n: walk(b,k,acc)
    elif isinstance(n,str) and k in EN_KEYS: acc.append(n)
def order(s):
    m=re.match(r"(\d+)\.(\d+)",str(s)); return (int(m.group(1)),int(m.group(2))) if m else (99,99)
L=[]
root=repo/"backend"/"lessons"
files=[p for p in root.rglob("*.yaml") if p.relative_to(root).parts[0].startswith("unit_") or p.relative_to(root).parts[0]=="a1_plus"]
for p in files:
    raw=p.read_text(encoding="utf-8-sig")
    try: d=json.loads(raw)
    except json.JSONDecodeError:
        import yaml; d=yaml.safe_load(raw)
    lv="A1+" if "a1_plus" in p.parts else "A1"
    t=[]; walk(d.get("cards",[]),None,t)
    L.append((lv,str(d.get("sub_lesson_id","")),d.get("title",""),d.get("vocabulary",[]) or [],t))
L.sort(key=lambda l:(l[0],order(l[1])))
first={}; cnt=collections.Counter()
for lv,sub,title,voc,t in L:
    for s in t+voc:
        for w in re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?",s):
            w=w.lower(); cnt[w]+=1; first.setdefault(w,(lv,sub))
print("lessons",len(L),"forms",len(first))
def known(w):
    w=w.lower()
    c={w,w+"s",w+"es",w+"ing",w+"ed",w+"d",w[:-1]+"ies" if w.endswith("y") else w, w[:-1]+"ing" if w.endswith("e") else w, w+w[-1]+"ing", w+w[-1]+"ed"}
    return any(x in first for x in c)
rows=list(csv.DictReader(open(repo/"docs/planning/coverage-benchmark-data/missing-oxford-a1-a2.csv",encoding="utf-8")))
still=[r for r in rows if not known(r["word"].split()[0])]
print("was missing",len(rows),"still",len(still), collections.Counter(r["list"] for r in still))
with open(out/"still-missing.csv","w",newline="",encoding="utf-8") as f:
    w=csv.DictWriter(f,fieldnames=rows[0].keys()); w.writeheader(); w.writerows(still)
with open(out/"words-now.csv","w",newline="",encoding="utf-8") as f:
    w=csv.writer(f); w.writerow(["word","first_level","first_lesson","occurrences"])
    for x in sorted(first): w.writerow([x,*first[x],cnt[x]])
by=collections.defaultdict(list)
for r in still: by[(r["list"][-2:],r["part_of_speech"])].append(r["word"])
for k in sorted(by): print(k,len(by[k]),":"," ".join(by[k]))
