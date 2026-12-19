from pathlib import Path
import os, json
import pypdfium2 as pdfium
from PIL import Image,ImageOps
os.chdir(Path(__file__).resolve().parent)
dest=Path('build')
text=[]
for name,count in [('DoorFare-Minor-Project-Proposal',40),('one-pager',1)]:
 doc=pdfium.PdfDocument(name+'.pdf')
 assert len(doc)==count,(name,len(doc))
 for i in range(len(doc)):
  pg=doc[i]
  w,h=pg.get_size()
  assert (abs(w-595)<2 and abs(h-842)<2) if count==1 else abs(w/h-16/9)<.005
  tp=pg.get_textpage()
  t=tp.get_text_bounded()
  assert len(t)>60,(name,i)
  text.append(t)
  img=pg.render(scale=1.35).to_pil().convert('RGB')
  img.save(dest/('one.png' if count==1 else f'pdf{i+1}.png'))
 print(name,count,'pages',round(w),round(h),'pt, rendered')
(dest/'pdftext.txt').write_text('\n'.join(text),encoding='utf8')
for tag in ['h1280-','h1920-','pdf','p']:
 for group in range(2):
  out=Image.new('RGB',(1440,1040),'#7d8593')
  for ix in range(20):
   n=group*20+ix+1
   im=Image.open(dest/f'{tag}{n}.png').convert('RGB')
   if tag.startswith('h'):assert im.width==int(tag[1:-1]) and im.height*16==im.width*9
   out.paste(ImageOps.contain(im,(356,201),Image.Resampling.LANCZOS),(ix%4*360+2,ix//4*208+3))
   if tag=='h1280-' and n in [2,7]:
    im.resize((768,432),Image.Resampling.LANCZOS).save(dest/f'preview-{n}.png')
  out.save(dest/f'm-{tag.strip("-")}-{group+1}.png')
Image.open(dest/'p41.png').resize((800,450),Image.Resampling.LANCZOS).save(dest/'toggle.png')
print('Checked render sets: PPTX 41, browser 40 x 2, PDF 40 + 1')