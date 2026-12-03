"""Check the A2 lesson map. Usage: python check_a2_design.py docs/product/course-design-a2.md our-words-after-a1plus.csv"""
import csv, re, sys
doc=open(sys.argv[1],encoding="utf-8").read()
known={r["word"] for r in csv.DictReader(open(sys.argv[2],encoding="utf-8"))}
NAMES={"ana","luis","sofia","diego","max","luna","rio","coco","mexico","canada","spain","english","spanish","i","tv","id"}
IRR="was were wasn't weren't had went met got grew saw found lost put sent wrote read said told ate drank made came left took slept woke did bought paid cost spent brought flew drove rode forgot felt could couldn't".split()
tok=lambda s:[w.lower() for w in re.findall(r"[A-Za-z]+(?:[’'][A-Za-z]+)?",s.replace("’","'"))]
def order(x): a,b=x.split("."); return (int(a),int(b))
lessons=[]; errs=[]
for line in doc.splitlines():
    m=re.match(r"^\d+\. (\d+\.\d+) (.+?) — (.*)$",line)
    if not m: continue
    num,title,rest=m.groups()
    if rest.startswith("no new language"):
        lessons.append((num,title,[],None,[])); continue
    m2=re.match(r"new: (.+?)\. Step: (.+?)[.?] Examples: (.+)$",rest)
    if not m2: errs.append(f"{num}: cannot parse"); continue
    items=re.findall(r"`([^`]+)`",m2.group(1)); step=m2.group(2); ex=re.findall(r"\*([^*]+)\*",m2.group(3))
    lessons.append((num,title,items,step,ex))
# order and unit endings
nums=[l[0] for l in lessons]
assert nums==sorted(nums,key=order), "order"
declared=set(); irr_at={}; total_items=0; irr_items=0; seen_items={}
for num,title,items,step,ex in lessons:
    if step is None:
        continue
    total_items+=len(items)
    if not 2<=len(items)<=8: errs.append(f"{num}: {len(items)} items")
    if step!="words only" and len(items)>4: errs.append(f"{num}: grammar step with {len(items)} items")
    for it in items:
        if it in seen_items: errs.append(f"{num}: item {it!r} already declared in {seen_items[it]}")
        seen_items[it]=num
        for w in tok(it.replace("(past)","")):
            declared.add(w)
            if w in IRR and w not in irr_at: irr_at[w]=num
        if any(w in IRR for w in tok(it)): irr_items+=1
    text=" ".join(ex); low=text.lower().replace("’","'")
    for w in tok(text):
        if w in known or w in declared or w in NAMES: continue
        base=[w[:-1],w[:-2],w[:-3],w[:-2] if w.endswith("'s") else w, w[:-1]+"e" if w.endswith("ed") else w, w[:-3]+"e" if w.endswith("ing") else w, w[:-3]+"y" if w.endswith("ies") else w, w[:-3]+"y" if w.endswith("ied") else w]
        if w.endswith(("s","es","ed","d","ing","er","est","'s","ly")) and any(b in known or b in declared for b in base if len(b)>1): continue
        errs.append(f"{num}: untaught word {w!r}")
    for w in tok(text):
        if w in IRR and w not in ("left","put","read","could","did","made","cost") and w not in irr_at: errs.append(f"{num}: irregular {w!r} used before declared")
    u=order(num)
    if u<(4,8) and re.search(r"going to (?!the |a |my |school|work|bed)\w+",low) and "going to go" not in low: errs.append(f"{num}: going to + verb before 4.8: {re.search(r'going to \w+',low).group(0)}")
    if u<(6,4) and re.search(r"\bwill\b|'ll\b|\bwon't\b",low): errs.append(f"{num}: will before 6.4")
    for pat,name in [(r"\b(was|were|wasn't|weren't) (?!amazing|boring|interesting)\w+ing\b","past continuous"),(r"\b(have|has|haven't|hasn't) (\w+ed|been|ever|never|gone|seen|done)\b","present perfect"),(r"\bif\b","conditional"),(r"\bused to\b","used to"),(r"\b(said|told \w+) that\b","reported speech"),(r"\bwhile\b","while")]:
        if re.search(pat,low): errs.append(f"{num}: kept-for-A2+ form ({name})")
# unit endings
units={}
for l in lessons: units.setdefault(l[0].split(".")[0],[]).append(l)
for u,ls in units.items():
    if not ls[-1][1].startswith("Mission") or not ls[-2][1].startswith("Review"): errs.append(f"unit {u}: must end review, mission")
    if any(l[3] is None for l in ls[:-2]): errs.append(f"unit {u}: empty lesson before the review")
# coverage table refs
valid=set(nums)
cov=doc.split("## Coverage")[1].split("## Left for A2+")[0]
for a,b in re.findall(r"(\d+\.\d+)(?:–(\d+\.\d+))?",cov):
    for x in (a,b):
        if x and x not in valid: errs.append(f"coverage: {x} is not a lesson")
for a in re.findall(r"\| (\d+\.\d+) \|",doc.split("## Grammar order")[1].split("## A2 Course Spine")[0]):
    l=[x for x in lessons if x[0]==a]
    if not l or l[0][3] in (None,"words only"): errs.append(f"grammar order: {a} has no grammar step")
steps=[l[0] for l in lessons if l[3] not in (None,"words only")]
table=re.findall(r"\| (\d+\.\d+) \|",doc.split("## Grammar order")[1].split("## A2 Course Spine")[0])
for s in steps:
    if s not in table: errs.append(f"grammar order: step lesson {s} missing from the table")
print("lessons",len(lessons),{u:len(ls) for u,ls in units.items()},"teaching",sum(1 for l in lessons if l[3] is not None),"items",total_items,"irregular forms",len(irr_at),sorted(irr_at),"grammar steps",len(steps))
print("\n".join(errs) if errs else "OK: no findings")
sys.exit(1 if errs else 0)
