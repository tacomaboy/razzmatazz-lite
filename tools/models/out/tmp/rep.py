"""py rep.py <file> <edits file>: edits are blocks 'old\n=>\nnew' separated by lines of '----'."""
import sys
p = sys.argv[1]
t = open(p, encoding='utf8').read()
for blk in open(sys.argv[2], encoding='utf8').read().split('\n----\n'):
    if not blk.strip():
        continue
    old, new = blk.split('\n=>\n') if '\n=>\n' in blk else (blk.split('\n=>')[0], '')
    old, new = old.strip('\n'), new.strip('\n')
    if t.count(old) != 1:
        sys.exit(f'{t.count(old)} matches for: {old[:90]}')
    t = t.replace(old, new)
open(p, 'w', encoding='utf8').write(t)
