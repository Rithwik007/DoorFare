from zipfile import ZipFile,ZIP_DEFLATED
from lxml import etree as E
import posixpath, json,sys,os
from pathlib import Path
P='{http://schemas.openxmlformats.org/presentationml/2006/main}'
A='{http://schemas.openxmlformats.org/drawingml/2006/main}'
R='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
Q='{http://schemas.openxmlformats.org/package/2006/relationships}'
rel=R[1:-1]+'/'
meta=json.load(open('build/nav.json',encoding='utf8'))
def xml(n):return E.tostring(n,encoding='UTF-8',standalone=True,xml_declaration=True)
def slide(i):return 'ppt/slides/slide%d.xml'%i
def links(i):return 'ppt/slides/_rels/slide%d.xml.rels'%i
if len(sys.argv)==1:
 with ZipFile('build/source.pptx') as z:
  data={k:z.read(k) for k in z.namelist()}
 for i,m in enumerate(meta,1):
  root=E.fromstring(data[slide(i)])
  rr=E.fromstring(data[links(i)])
  shapes={c.get('name'):c for c in root.iter(P+'cNvPr')}
  for name,c in shapes.items():
   c.set('descr',m['alt'].get(name) or ' '.join(t.text or '' for t in c.getparent().getparent().iter(A+'t')) or 'Section divider')
  for ix,(name,target) in enumerate(m['links'].items()):
   c=shapes[name]
   rid='rIdNav'+str(ix+1)
   x=E.SubElement(rr,Q+'Relationship',Id=rid,Type=rel+('slide' if target else 'hyperlink'),Target=('slide%d.xml'%target if target else 'doorfare-deck.html#demo'))
   if not target:x.set('TargetMode','External')
   h=E.Element(A+'hlinkClick',{R+'id':rid,'tooltip':('Go to '+meta[target-1]['title'] if target else 'Open the offline planner')})
   if target:h.set('action','ppaction://hlinksldjump')
   c.insert(0,h)
  tr=E.Element(P+'transition',spd='fast',advClick='1');E.SubElement(tr,P+'fade')
  ext=root.find(P+'extLst')
  if ext is None:root.append(tr)
  else:root.insert(root.index(ext),tr)
  data[slide(i)]=xml(root);data[links(i)]=xml(rr)
 with ZipFile('build/candidate.pptx','w',compression=ZIP_DEFLATED) as out:
  for k,v in data.items():out.writestr(k,v)
path=sys.argv[1] if len(sys.argv)>1 else 'build/candidate.pptx'
total=notes=alt=0
texts=[]
with ZipFile(path) as z:
 assert not z.testzip()
 for i,m in enumerate(meta,1):
  r=E.fromstring(z.read(slide(i)))
  targets={x.get('Id'):x.get('Target') for x in E.fromstring(z.read(links(i)))}
  assert len(list(r.iter(A+'hlinkClick')))==len(m['links'])
  for node in r.iter(A+'hlinkClick'):
   t=targets[node.get(R+'id')];name=node.getparent().get('name')
   if t.endswith('.xml'):
    assert 'ppt/slides/'+t in z.namelist() and t=='slide%d.xml'%m['links'][name]
   else:assert t=='doorfare-deck.html#demo' and Path(t.split('#')[0]).is_file()
   total+=1
  for node in r.iter(P+'cNvPr'):
   if node.getparent().tag not in (P+'nvGrpSpPr',):assert node.get('descr');alt+=1
  note=E.fromstring(z.read('ppt/notesSlides/notesSlide%d.xml'%i))
  paras=note.findall('.//'+A+'p')
  pts=[''.join(pt.itertext()) for pt in paras];ix=pts.index('Notes')
  assert pts[ix:ix+5]==['Notes',m['note'],'','','Sources'],i
  assert pts[ix+5].startswith('C')
  for j in [ix,ix+4]:assert paras[j].find('.//'+A+'rPr').get('b') in ('true','1')
  for j in [ix+1,ix+5]:assert paras[j].find('.//'+A+'buChar') is not None
  texts.extend(t.text or '' for t in r.iter(A+'t'));texts.extend(pts);notes+=1
print('PPTX checks:',notes,'notes,',total,'links,',alt,'described objects')
Path('build/slide-text.txt').write_text('\n'.join(texts),encoding='utf8')