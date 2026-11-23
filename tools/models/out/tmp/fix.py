p = 'tools/models/out/tmp/patch_judge.py'
s = open(p, encoding='utf8').read()
a = s.index('rep("""writeFileSync(join(dir, \'judge.md\')')
b = s.index("open(p, 'w'")
s = s[:a] + '''s = s.replace("join(dir, 'judge.md')", "join(dir, `${report}.md`)")
assert s.count("judge.md'") == 0
''' + s[b:]
open(p, 'w', encoding='utf8').write(s)
