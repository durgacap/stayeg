'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, ImagePlus, Loader2, AlertCircle, ZoomIn, Download, Trash2, FileImage, Star,
} from 'lucide-react';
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
const MAX_DIMENSION = 1600;
const TARGET_QUALITY = 0.82;

/**
 * Client-side photo optimizer — shrinks large smartphone photos (often 6–12 MB)
 * to crisp listing images (max 1600 px wide/tall, WebP/JPEG) before upload so
 * PG owners on mobile data don't hit server size limits or slow uploads.
 */
async function optimizeImage(file: File): Promise<File> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) return file;
  // Skip tiny already-optimized images
  if (file.size <= 350 * 1024) return file;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
          const scale = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const preferredType = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const ext = preferredType === 'image/webp' ? 'webp' : 'jpg';
            const baseName = file.name.replace(/\.[^/.]+$/, '');
            resolve(new File([blob], `${baseName}.${ext}`, { type: preferredType }));
          },
          preferredType,
          TARGET_QUALITY
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export default function ImageUpload({
  images, onImagesChange, maxFiles = 10, maxSize = 5,
  label = 'Upload Images',
  description = 'Tap to upload from gallery or camera. Large phone photos are auto-optimized (JPG, PNG, WebP).',
}: ImageUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const latestImagesRef = useRef<string[]>(images);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<{ name: string; progress: number; status?: string }[]>([]);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    latestImagesRef.current = images;
  }, [images]);

  const uploadFile = async (file: File, onProgress?: (p: number) => void): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);

    let progress = 15;
    const progressInterval = setInterval(() => {
      progress += Math.random() * 22 + 5;
      if (progress > 90) progress = 90;
      onProgress?.(progress);
    }, 150);

    try {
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
    const uploadedUrls: string[] = [];
    const queue: { file: File; name: string; progress: number; status: string }[] = [];
    const fileArray = Array.from(files);
    const currentCount = latestImagesRef.current.length;

    for (const rawFile of fileArray) {
      if (currentCount + queue.length >= maxFiles) {
        newErrors.push(`Maximum ${maxFiles} photos allowed`);
        break;
      }
      if (!ACCEPTED_TYPES.includes(rawFile.type)) {
        newErrors.push(`${rawFile.name}: Unsupported format (JPG, PNG, WebP only)`);
        continue;
      }
      // Allow raw phone photos up to 15 MB — optimizeImage shrinks them before server upload
      if (rawFile.size > 15 * 1024 * 1024) {
        newErrors.push(`${rawFile.name}: File is over 15MB`);
        continue;
      }
      queue.push({ file: rawFile, name: rawFile.name, progress: 5, status: 'Optimizing...' });
    }

    setErrors(newErrors);
    if (queue.length === 0) return;

    setUploadingFiles(queue.map(({ name, progress, status }) => ({ name, progress, status })));

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      try {
        const optimized = await optimizeImage(item.file);
        if (optimized.size > maxSize * 1024 * 1024) {
          setErrors((prev) => [...prev, `${item.name}: Still exceeds ${maxSize}MB after optimization`]);
          continue;
        }
        setUploadingFiles((prev) =>
          prev.map((u, idx) => (idx === i ? { ...u, progress: 20, status: 'Uploading...' } : u))
        );
        const url = await uploadFile(optimized, (progress) => {
          setUploadingFiles((prev) =>
            prev.map((u, idx) => (idx === i ? { ...u, progress } : u))
          );
        });
        uploadedUrls.push(url);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upload failed';
        setErrors((prev) => [...prev, `${item.name}: ${message}`]);
      }
    }

    setTimeout(() => {
      setUploadingFiles([]);
      if (uploadedUrls.length > 0) {
        onImagesChange([...latestImagesRef.current, ...uploadedUrls].slice(0, maxFiles));
      }
    }, 250);
  }, [maxFiles, maxSize, onImagesChange]);

  const removeImage = (index: number) => {
    const next = [...images];
    next.splice(index, 1);
    onImagesChange(next);
  };

  const makeCover = (index: number) => {
    if (index === 0) return;
    const next = [...images];
    const [picked] = next.splice(index, 1);
    next.unshift(picked);
    onImagesChange(next);
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files.length > 0) addImages(e.dataTransfer.files);
  };
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if ((e.target.files?.length ?? 0) > 0) {
      addImages(e.target.files!);
      e.target.value = '';
    }
  };

  useEffect(() => {
    if (errors.length > 0) {
      const t = setTimeout(() => setErrors([]), 6000);
      return () => clearTimeout(t);
    }
  }, [errors]);

  const isFull = images.length >= maxFiles;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{label}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        </div>
        <Badge variant="secondary" className="text-xs shrink-0">{images.length}/{maxFiles}</Badge>
      </div>

      {!isFull && (
        <motion.div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative border-2 border-dashed rounded-xl p-5 md:p-7 cursor-pointer transition-all duration-200 text-center ${
            isDragging
              ? 'border-brand-teal bg-brand-teal/10 scale-[1.01]'
              : 'border-border hover:border-brand-teal/40 hover:bg-brand-teal/5'
          }`}
          whileTap={{ scale: 0.99 }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFileSelect}
            className="hidden"
          />
          <div className={`mx-auto w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${isDragging ? 'bg-brand-teal/20' : 'bg-muted'}`}>
            {isDragging ? <Upload className="size-5 text-brand-teal" /> : <ImagePlus className="size-5 text-muted-foreground" />}
          </div>
          <p className="text-sm font-medium text-foreground mt-2.5">
            {isDragging ? 'Drop photos here' : 'Add PG photos (rooms, building, dining)'}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Drag &amp; drop or <span className="text-brand-teal font-medium">tap to choose</span>
          </p>
          <p className="text-[10px] text-muted-foreground mt-1.5">
            Auto-resized for fast loading · JPG, PNG, WebP · Up to {maxFiles} photos
          </p>
        </motion.div>
      )}

      {isFull && (
        <div className="border-2 border-dashed border-border rounded-xl p-4 text-center bg-muted/30">
          <p className="text-sm text-muted-foreground">
            <FileImage className="size-4 inline mr-1.5" />
            Maximum {maxFiles} photos reached. Remove one to add more.
          </p>
        </div>
      )}

      <AnimatePresence>
        {errors.map((error, i) => (
          <motion.div
            key={`err-${i}`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span className="text-xs">{error}</span>
          </motion.div>
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {uploadingFiles.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-2"
          >
            {uploadingFiles.map((file, i) => (
              <div key={`up-${i}`} className="flex items-center gap-3 p-2 rounded-lg bg-brand-teal/5">
                <Loader2 className="size-4 text-brand-teal animate-spin shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-foreground truncate">
                    {file.name} {file.status ? `· ${file.status}` : ''}
                  </p>
                  <Progress value={file.progress} className="h-1.5 mt-1" />
                </div>
                <span className="text-xs text-muted-foreground shrink-0">{Math.round(file.progress)}%</span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {images.length > 0 && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {images.map((image, index) => (
              <motion.div
                key={`${image}-${index}`}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className={`relative group rounded-xl overflow-hidden border aspect-square bg-muted ${
                  index === 0 ? 'border-brand-teal ring-1 ring-brand-teal/40' : 'border-border'
                }`}
              >
                <img
                  src={image}
                  alt={index === 0 ? 'Cover photo' : `PG photo ${index + 1}`}
                  className="w-full h-full object-cover cursor-pointer"
                  loading="lazy"
                  onClick={() => setPreviewImage(image)}
                />
                {/* Top-left badge: Cover vs # */}
                <Badge
                  className={`absolute top-1.5 left-1.5 text-[10px] h-5 px-1.5 border-0 ${
                    index === 0 ? 'bg-brand-teal text-white' : 'bg-black/60 text-white'
                  }`}
                >
                  {index === 0 ? 'Cover' : index + 1}
                </Badge>

                {/* Always-visible compact action bar on touch/mobile, clean overlay on desktop */}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-gradient-to-t from-black/75 via-black/45 to-transparent p-1.5 pt-5">
                  {index > 0 && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); makeCover(index); }}
                      title="Set as cover photo"
                      aria-label={`Set photo ${index + 1} as cover`}
                      className="size-7 bg-amber-500/95 rounded-lg flex items-center justify-center hover:bg-amber-500 transition-colors shadow-sm"
                    >
                      <Star className="size-3.5 text-white fill-white" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setPreviewImage(image); }}
                    title="Preview photo"
                    aria-label={`Preview photo ${index + 1}`}
                    className="size-7 bg-white/95 rounded-lg flex items-center justify-center hover:bg-white transition-colors shadow-sm"
                  >
                    <ZoomIn className="size-3.5 text-foreground" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); removeImage(index); }}
                    title="Remove photo"
                    aria-label={`Remove photo ${index + 1}`}
                    className="size-7 bg-red-500/95 rounded-lg flex items-center justify-center hover:bg-red-500 transition-colors shadow-sm"
                  >
                    <Trash2 className="size-3.5 text-white" />
                  </button>
                </div>
              </motion.div>
            ))}
            {!isFull && (
              <motion.button
                type="button"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                onClick={() => fileInputRef.current?.click()}
                className="aspect-square rounded-xl border-2 border-dashed border-border hover:border-brand-teal/40 bg-muted/30 flex flex-col items-center justify-center cursor-pointer transition-colors group"
              >
                <ImagePlus className="size-5 text-muted-foreground group-hover:text-brand-teal transition-colors" />
                <span className="text-[10px] text-muted-foreground mt-1 group-hover:text-brand-teal transition-colors">Add</span>
              </motion.button>
            )}
          </div>
          {images.length > 1 && (
            <p className="text-[11px] text-muted-foreground">
              Tap the <Star className="size-3 inline text-amber-500 fill-amber-500 mx-0.5" /> icon on any photo to make it your #1 public cover image.
            </p>
          )}
        </div>
      )}

      <Dialog open={!!previewImage} onOpenChange={(open) => { if (!open) setPreviewImage(null); }}>
        <DialogContent className="max-w-4xl p-2 sm:p-6">
          <DialogTitle className="sr-only">Image Preview</DialogTitle>
          {previewImage && (
            <div className="relative">
              <img src={previewImage} alt="Preview" className="w-full max-h-[70vh] object-contain rounded-lg" />
              <div className="flex items-center justify-center gap-2 mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-brand-teal/20 text-brand-teal hover:bg-brand-teal/10 rounded-lg"
                  onClick={() => {
                    const link = document.createElement('a');
                    link.download = 'stayeg-pg-photo.jpg';
                    link.href = previewImage;
                    link.click();
                  }}
                >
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
