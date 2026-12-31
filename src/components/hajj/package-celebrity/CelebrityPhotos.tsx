'use client';

import { PhotoSubjectProvider } from '@/components/hajj/photo-tool/PhotoSubject';

import { DocumentPhoto, type PackageDocumentsProps } from '../package/PackageDocuments';

/** The passport photo, then the passport copy, side by side where there is room. */
export default function CelebrityPhotos(props: PackageDocumentsProps) {
  return (
    <PhotoSubjectProvider value={props.travellerNumber ? 'traveller' : 'self'}>
      <div className="@container">
        <div className="grid gap-4 @xl:grid-cols-2">
          <DocumentPhoto {...props} kind="pasfoto" />
          <DocumentPhoto {...props} kind="passport" />
        </div>
      </div>
    </PhotoSubjectProvider>
  );
}
