'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, X, ImagePlus, Loader2, AlertCircle, ZoomIn, Download, Trash2, FileImage } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { authFetch } from '@/lib/api-client';

interface ImageUploadProps {
  images: string[];
  onImagesChange: (images: string[]) => void;
  maxFiles?: number;
  maxSize?: number;
  label?: string;
  description?: string;
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function ImageUpload({
  images, onImagesChange, maxFiles = 10, maxSize = 5,
  label = 'Upload Images', description = 'Drag & drop or click to upload. JPG, PNG, WebP up to 5MB.',
}: ImageUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<{ name: string; progress: number }[]>([]);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const uploadFile = async (file: File, onProgress?: (p: number) => void): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);

    // Simulate progress for upload
    let progress = 0;
    const progressInterval = setInterval(() => {
      progress += Math.random() * 25 + 5;
      if (progress > 90) progress = 90;
      onProgress?.(progress);
    }, 150);

    try {
      // authFetch attaches the session Bearer token — /api/upload requires it
      const res = await authFetch('/api/upload', { method: 'POST', body: formData });
      clearInterval(progressInterval);

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Upload failed');
      }

      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Upload failed');

      onProgress?.(100);
      return data.data.url;
    } catch (err) {
      clearInterval(progressInterval);
      throw err;
    }
  };

  const addImages = useCallback(async (files: FileList | File[]) => {
    const newErrors: string[] = [];
    const newImages: string[] = [];
    const queue: { name: string; progress: number }[] = [];
    const fileArray = Array.from(files);

    for (const file of fileArray) {
      if (images.length + newImages.length + queue.length >= maxFiles) { newErrors.push(`Maximum ${maxFiles} files allowed`); break; }
      if (!ACCEPTED_TYPES.includes(file.type)) { newErrors.push(`${file.name}: Unsupported format (JPG, PNG, WebP only)`); continue; }
      if (file.size > maxSize * 1024 * 1024) { newErrors.push(`${file.name}: Exceeds ${maxSize}MB limit`); continue; }
      queue.push({ name: file.name, progress: 0 });
    }

    setErrors(newErrors);
    setUploadingFiles([...queue]);

    for (let i = 0; i < queue.length; i++) {
      const file = fileArray[i];
      if (!file || !ACCEPTED_TYPES.includes(file.type) || file.size > maxSize * 1024 * 1024) continue;

      try {
        const dataUrl = await uploadFile(file, (progress) => {
          setUploadingFiles((prev) => prev.map((item, idx) => idx === i ? { ...item, progress } : item));
        });
        newImages.push(dataUrl);
      } catch (err: any) {
        setErrors(prev => [...prev, `${file.name}: ${err.message || 'Upload failed'}`]);
      }
    }

    setTimeout(() => {
      setUploadingFiles([]);
      if (newImages.length > 0) onImagesChange([...images, ...newImages]);
    }, 300);
  }, [images, maxFiles, maxSize, onImagesChange]);

  const removeImage = (index: number) => { const next = [...images]; next.splice(index, 1); onImagesChange(next); };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); };
  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); if (e.dataTransfer.files.length > 0) addImages(e.dataTransfer.files); };
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => { if ((e.target.files?.length ?? 0) > 0) { addImages(e.target.files!); e.target.value = ''; } };

  useEffect(() => { if (errors.length > 0) { const t = setTimeout(() => setErrors([]), 5000); return () => clearTimeout(t); } }, [errors]);

  const isFull = images.length >= maxFiles;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div><p className="text-sm font-medium text-foreground">{label}</p><p className="text-xs text-muted-foreground mt-0.5">{description}</p></div>
        <Badge variant="secondary" className="text-xs">{images.length}/{maxFiles}</Badge>
      </div>

      {!isFull && (
        <motion.div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative border-2 border-dashed rounded-xl p-6 md:p-8 cursor-pointer transition-all duration-200 text-center ${
            isDragging
              ? 'border-brand-teal bg-brand-teal/10 scale-[1.01]'
              : 'border-border hover:border-brand-teal/40 hover:bg-brand-teal/5'
          }`}
          whileTap={{ scale: 0.99 }}
        >
          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleFileSelect} className="hidden" />
          <div className={`mx-auto w-12 h-12 rounded-xl flex items-center justify-center transition-colors ${isDragging ? 'bg-brand-teal/20' : 'bg-muted'}`}>
            {isDragging ? <Upload className="size-6 text-brand-teal" /> : <ImagePlus className="size-6 text-muted-foreground" />}
          </div>
          <p className="text-sm font-medium text-foreground mt-3">{isDragging ? 'Drop images here' : 'Drag & drop images here'}</p>
          <p className="text-xs text-muted-foreground mt-1">or <span className="text-brand-teal font-medium">click to browse</span></p>
          <p className="text-[10px] text-muted-foreground mt-2">JPG, PNG, WebP • Max {maxSize}MB each • Up to {maxFiles} files</p>
        </motion.div>
      )}

      {isFull && (
        <div className="border-2 border-dashed border-border rounded-xl p-4 text-center bg-muted/30">
          <p className="text-sm text-muted-foreground"><FileImage className="size-4 inline mr-1.5" />Maximum {maxFiles} images reached. Remove some to add more.</p>
        </div>
      )}

      <AnimatePresence>
        {errors.map((error, i) => (
          <motion.div key={`err-${i}`} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
            <AlertCircle className="size-4 shrink-0" /><span className="text-xs">{error}</span>
          </motion.div>
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {uploadingFiles.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="space-y-2">
            {uploadingFiles.map((file, i) => (
              <div key={`up-${i}`} className="flex items-center gap-3 p-2 rounded-lg bg-brand-teal/5">
                <Loader2 className="size-4 text-brand-teal animate-spin shrink-0" />
                <div className="flex-1 min-w-0"><p className="text-xs text-foreground truncate">{file.name}</p><Progress value={file.progress} className="h-1.5 mt-1" /></div>
                <span className="text-xs text-muted-foreground shrink-0">{Math.round(file.progress)}%</span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {images.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
          {images.map((image, index) => (
            <motion.div key={image + index} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="relative group rounded-xl overflow-hidden border border-border aspect-square bg-muted">
              <img src={image} alt={`Upload ${index + 1}`} className="w-full h-full object-cover" loading="lazy" />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all duration-200 flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100">
                <button onClick={(e) => { e.stopPropagation(); setPreviewImage(image); }} className="size-8 bg-white/90 rounded-lg flex items-center justify-center hover:bg-white transition-colors shadow-sm"><ZoomIn className="size-4 text-foreground" /></button>
                <button onClick={(e) => { e.stopPropagation(); removeImage(index); }} className="size-8 bg-red-500/90 rounded-lg flex items-center justify-center hover:bg-red-500 transition-colors shadow-sm"><Trash2 className="size-4 text-white" /></button>
              </div>
              <Badge className="absolute top-1.5 left-1.5 text-[10px] h-5 px-1.5 bg-black/50 text-white border-0">{index + 1}</Badge>
            </motion.div>
          ))}
          {!isFull && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => fileInputRef.current?.click()} className="aspect-square rounded-xl border-2 border-dashed border-border hover:border-brand-teal/40 bg-muted/30 flex flex-col items-center justify-center cursor-pointer transition-colors group">
              <ImagePlus className="size-6 text-muted-foreground group-hover:text-brand-teal transition-colors" /><span className="text-[10px] text-muted-foreground mt-1 group-hover:text-brand-teal transition-colors">Add</span>
            </motion.div>
          )}
        </div>
      )}

      <Dialog open={!!previewImage} onOpenChange={(open) => { if (!open) setPreviewImage(null); }}>
        <DialogContent className="max-w-4xl p-2 sm:p-6"><DialogTitle className="sr-only">Image Preview</DialogTitle>
          {previewImage && (
            <div className="relative">
              <img src={previewImage} alt="Preview" className="w-full max-h-[70vh] object-contain rounded-lg" />
              <div className="flex items-center justify-center gap-2 mt-4">
                <Button variant="outline" size="sm" className="border-brand-teal/20 text-brand-teal hover:bg-brand-teal/10 rounded-lg" onClick={() => { const link = document.createElement('a'); link.download = 'stayeg-image.png'; link.href = previewImage; link.click(); }}>
                  <Download className="size-4 mr-1.5" />Download
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
