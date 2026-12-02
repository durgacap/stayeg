#!/usr/bin/env python3
"""Merge covers with body PDFs, normalize to A4, set metadata."""
from pypdf import PdfReader, PdfWriter

A4_W, A4_H = 595.28, 841.89

def normalize(page):
    box = page.mediabox
    w, h = float(box.width), float(box.height)
    if abs(w - A4_W) > 0.1 or abs(h - A4_H) > 0.1:
        page.scale_to(A4_W, A4_H)
    return page

def merge(cover, body, out, title, author):
    writer = PdfWriter()
    writer.add_page(normalize(PdfReader(cover).pages[0]))
    for p in PdfReader(body).pages:
        writer.add_page(normalize(p))
    writer.add_metadata({'/Title': title, '/Author': author, '/Creator': 'StayEg',
                         '/Subject': title})
    with open(out, 'wb') as f:
        writer.write(f)
    print(f'OK {out}: {len(writer.pages)} pages')

merge('/home/z/my-project/deliverables/cover_prd.pdf',
      '/home/z/my-project/deliverables/build_prd_body.pdf',
      '/home/z/my-project/deliverables/StayEg_PRD_v1.0.pdf',
      'StayEg - Product Requirements Document v1.0', 'StayEg Product Team')
merge('/home/z/my-project/deliverables/cover_uiux.pdf',
      '/home/z/my-project/deliverables/build_uiux_body.pdf',
      '/home/z/my-project/deliverables/StayEg_UIUX_Design_File_v1.0.pdf',
      'StayEg - UI/UX Design File v1.0', 'StayEg Design Team')
