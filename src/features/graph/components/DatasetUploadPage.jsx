import { useState, useRef, useEffect } from 'react';
import { IoArrowBack, IoDocumentText } from 'react-icons/io5';
import { FaFileExcel, FaFileCsv } from 'react-icons/fa';
import { useNavigate, useLocation } from 'react-router-dom';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { brand, tw } from '@/theme/colors';

const DataProcessingBackground = ({ isUploading }) => {
    const canvasRef = useRef(null);
    const particlesRef = useRef([]);
    const isUploadingRef = useRef(isUploading);

    useEffect(() => {
        isUploadingRef.current = isUploading;
    }, [isUploading]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        let animationFrameId;

        const handleResize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            
            // Initialize or re-initialize particles if needed
            if (particlesRef.current.length === 0) {
                 const count = 80;
                 for (let i = 0; i < count; i++) {
                     particlesRef.current.push({
                         x: Math.random() * canvas.width,
                         y: Math.random() * canvas.height,
                         vx: (Math.random() - 0.5) * 0.5,
                         vy: (Math.random() - 0.5) * 0.5,
                         size: Math.random() * 2 + 1
                     });
                 }
            }
        };
        window.addEventListener('resize', handleResize);
        handleResize();

        const render = () => {
            const width = canvas.width;
            const height = canvas.height;
            const processing = isUploadingRef.current;
            
            ctx.clearRect(0, 0, width, height);
            
            // Draw connections
            if (processing) {
                 ctx.strokeStyle = brand.primary; // Faint green lines
                 ctx.lineWidth = 0.5;
                 
                 const particles = particlesRef.current;
                 // Connect particles that are close enough
                 for (let i = 0; i < particles.length; i++) {
                     for (let j = i + 1; j < particles.length; j++) {
                         const dx = particles[i].x - particles[j].x;
                         const dy = particles[i].y - particles[j].y;
                         const distSq = dx * dx + dy * dy;
                         
                         // Connection threshold (250px) - use squared distance first for performance
                         if (distSq < 62500) { // 250 * 250 = 62500
                             const dist = Math.sqrt(distSq);
                             ctx.globalAlpha = 0.40 * (1 - dist / 250);
                             ctx.beginPath();
                             ctx.moveTo(particles[i].x, particles[i].y);
                             ctx.lineTo(particles[j].x, particles[j].y);
                             ctx.stroke();
                         }
                     }
                 }
            }

            // Draw dots
            particlesRef.current.forEach(p => {
                // Update position
                const speedMult = processing ? 4 : 0.5; // Fast when uploading, slow when idle
                
                p.x += p.vx * speedMult;
                p.y += p.vy * speedMult;
                
                // Wrap around screen
                if (p.x < 0) p.x = width;
                if (p.x > width) p.x = 0;
                if (p.y < 0) p.y = height;
                if (p.y > height) p.y = 0;
                
                // Draw
                ctx.fillStyle = brand.primary; // Muted green dots
                ctx.globalAlpha = processing ? 0.6 : 0.2; // Stronger when processing
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                ctx.fill();
            });

            animationFrameId = requestAnimationFrame(render);
        };
        
        render();
        
        return () => {
            window.removeEventListener('resize', handleResize);
            cancelAnimationFrame(animationFrameId);
        };
    }, []);

    return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

const GraphPage = () => {
        const [uploadedFile, setUploadedFile] = useState(null);
        const [isDragOver, setIsDragOver] = useState(false);
        const [uploadProgress, setUploadProgress] = useState(0);
        const fileInputRef = useRef(null);
        const navigate = useNavigate();
        const location = useLocation();
        const query = new URLSearchParams(location.search);
        const projectId = query.get('id');

        const getFileIcon = (fileName) => {
                const extension = fileName.split('.').pop().toLowerCase();
                if (extension === 'csv') {
                        return <FaFileCsv className="text-green-500" />;
                } else if (extension === 'xlsx' || extension === 'xls') {
                        return <FaFileExcel className="text-green-600" />;
                }
                return <IoDocumentText className={tw.textPrimary} />;
        };

        const handleDragOver = (e) => {
                e.preventDefault();
                setIsDragOver(true);
        };

        const handleDragLeave = (e) => {
                e.preventDefault();
                setIsDragOver(false);
        };

        const handleDrop = (e) => {
                e.preventDefault();
                setIsDragOver(false);
                const files = e.dataTransfer.files;
                if (files.length > 0) {
                        handleFileSelection(files[0]);
                }
        };

        const handleFileInput = (e) => {
                const files = e.target.files;
                if (files.length > 0) {
                        handleFileSelection(files[0]);
                }
        };

        const handleFileSelection = (file) => {
                // Check file type
                const allowedTypes = ['.csv', '.xlsx', '.xls'];
                const fileExtension = '.' + file.name.split('.').pop().toLowerCase();
                
                if (!allowedTypes.includes(fileExtension)) {
                        alert('Please upload only CSV, XLSX, or XLS files.');
                        return;
                }

                // Check file size (10MB limit)
                if (file.size > 10 * 1024 * 1024) {
                        alert('File size must be less than 10MB.');
                        return;
                }

                setUploadedFile(file);
                
                // Simulate upload progress
                setUploadProgress(0);
                const progressInterval = setInterval(() => {
                        setUploadProgress(prev => {
                                if (prev >= 100) {
                                        clearInterval(progressInterval);
                                        return 100;
                                }
                                return prev + 10;
                        });
                }, 100);
        };

        const removeFile = () => {
                setUploadedFile(null);
                setUploadProgress(0);
                if (fileInputRef.current) {
                        fileInputRef.current.value = '';
                }
        };

        const handleNext = () => {
                if (uploadedFile) {
                        const fileExtension = uploadedFile.name.split('.').pop().toLowerCase();
                        
                        const processData = async (data, meta = {}, parsedItems = []) => {
                                // Extract headers to create items (columns) for the sidebar
                                
                                const items = parsedItems.length > 0 ? parsedItems : [];

                                // Determine column types based on data
                                const columns = meta.fields || (data.length > 0 ? Object.keys(data[0]) : []);
                                const columnTypes = columns.map(column => {
                                        // Sample first few non-null values to determine type
                                        const sampleValues = data.slice(0, Math.min(100, data.length))
                                                .map(row => row[column])
                                                .filter(val => val !== null && val !== undefined && val !== '');
                                        
                                        if (sampleValues.length === 0) {
                                                return { name: column, type: 'category' };
                                        }
                                        
                                        // Check if values are numeric
                                        const numericValues = sampleValues.filter(val => !isNaN(parseFloat(val)) && isFinite(val));
                                        const numericRatio = numericValues.length / sampleValues.length;
                                        
                                        // If more than 80% are numeric, consider it continuous
                                        if (numericRatio > 0.8) {
                                                return { name: column, type: 'continuous' };
                                        } else {
                                                return { name: column, type: 'category' };
                                        }
                                });

                                // Upload raw file to MinIO
                                let file_s3_key = null;
                                try {
                                    const formData = new FormData();
                                    formData.append("file", uploadedFile);
                                    const uploadRes = await fetch('/api/datasets/upload', {
                                        method: 'POST',
                                        body: formData
                                    });
                                    if (uploadRes.ok) {
                                        const uploadData = await uploadRes.json();
                                        file_s3_key = uploadData.s3_key;
                                    }
                                } catch (err) {
                                    console.warn("Failed to upload file to MinIO:", err);
                                }

                                const newDataset = {
                                                name: uploadedFile.name,
                                                expanded: true, // Auto-expand the new dataset
                                                data: data,
                                                columns: columns,   // plain string array — preserves original column order
                                                columnTypes: columnTypes,
                                                items: items,
                                                project_id: projectId
                                };

                                try {
                                    const response = await fetch('/api/datasets/', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({
                                            name: uploadedFile.name,
                                            data: data,
                                            project_id: projectId,
                                            project_metadata: {
                                                columns,
                                                columnTypes,
                                                items,
                                                file_s3_key
                                            }
                                        })
                                    });
                                    if (response.ok) {
                                        const saved = await response.json();
                                        
                                        // Auto-rename the project to match the dataset name
                                        try {
                                            const baseName = uploadedFile.name.replace(/\.[^/.]+$/, "");
                                            await fetch(`/api/sketch/v1/${projectId}/rename`, {
                                                method: 'PUT',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ name: baseName })
                                            });
                                        } catch (e) {
                                            console.warn("Could not auto-rename project:", e);
                                        }

                                        navigate(`/analysis?id=${saved.id}&projectId=${projectId}`);
                                    } else {
                                        navigate('/analysis', { state: { newDataset } });
                                    }
                                } catch (err) {
                                    console.error("Failed to save dataset:", err);
                                    navigate('/analysis', { state: { newDataset } });
                                }
                        };

                        if (fileExtension === 'csv') {
                                Papa.parse(uploadedFile, {
                                        header: true,
                                        skipEmptyLines: true,
                                        complete: (results) => {
                                                processData(results.data, results.meta);
                                        }
                                });
                        } else if (['xlsx', 'xls'].includes(fileExtension)) {
                                const reader = new FileReader();
                                reader.onload = (e) => {
                                        const data = new Uint8Array(e.target.result);
                                        const workbook = XLSX.read(data, { type: 'array' });
                                        
                                        const parseSheet = (worksheet) => {
                                            const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
                                            if (rawRows.length === 0) return { data: [], headers: [] };
                                            const headers = rawRows[0].map(String);
                                            const jsonData = rawRows.slice(1).map(rowArr => {
                                              const obj = {};
                                              headers.forEach((h, i) => { obj[h] = rowArr[i] ?? ''; });
                                              return obj;
                                            });
                                            return { data: jsonData, headers };
                                        };

                                        const sheetNames = workbook.SheetNames;
                                        const mainSheet = parseSheet(workbook.Sheets[sheetNames[0]]);
                                        
                                        const parsedItems = [];
                                        for (let i = 1; i < sheetNames.length; i++) {
                                            const sheetData = parseSheet(workbook.Sheets[sheetNames[i]]);
                                            parsedItems.push({
                                                subdatasetname: sheetNames[i],
                                                name: sheetNames[i],
                                                subdatasetdata: sheetData.data,
                                                subdatasetcolumnname: sheetData.headers,
                                                data: sheetData.data,
                                                columns: sheetData.headers,
                                                graphs: [],
                                                analyses: []
                                            });
                                        }
                                        
                                        if (mainSheet.data.length > 0 || parsedItems.length > 0) {
                                            processData(mainSheet.data, { fields: mainSheet.headers }, parsedItems);
                                        }
                                };
                                reader.readAsArrayBuffer(uploadedFile);
                        }
                }
        };

        return (
                <div className={`relative w-screen h-screen overflow-hidden ${tw.bgSecondary} bg-opacity-30`}>
                        {/* Background Animation */}
                        <DataProcessingBackground isUploading={uploadProgress > 0} />
                        
                        {/* Content */}
                        <div className="relative z-10 flex items-center justify-center min-h-screen p-8">
                                <div className="max-w-6xl w-full">
                                        <div className="bg-white rounded-3xl shadow-xl p-8">
                                                {/* Back Arrow */}
                                                <div className="mb-6">
                                                        <button className="text-gray-600 hover:text-gray-800 text-2xl flex items-center">
                                                                <IoArrowBack />
                                                        </button>
                                                </div>

                                                {/* Main Content with Vertical Divider */}
                                                <div className="flex gap-8">
                                                        {/* Upload Section */}
                                                        <div className="flex-1">
                                                                {/* Upload Area */}
                                                                <div 
                                                                        className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all duration-300 ${
                                                                                isDragOver 
                                                                                        ? `${tw.borderPrimary} ${tw.bgSecondary}` 
                                                                                        : `${tw.borderPrimary} ${tw.bgSecondary}`
                                                                        }`}
                                                                        onDragOver={handleDragOver}
                                                                        onDragLeave={handleDragLeave}
                                                                        onDrop={handleDrop}
                                                                >
                                                                        {!uploadedFile ? (
                                                                                <>
                                                                                        <div className={`text-6xl mb-6 ${tw.textPrimary}`}>
                                                                                                <IoDocumentText className="mx-auto" />
                                                                                        </div>
                                                                                        <h3 className="text-xl font-medium text-gray-700 mb-6">
                                                                                                Choose a file or drag & drop it here
                                                                                        </h3>
                                                                                        <button
                                                                                                onClick={() => fileInputRef.current?.click()}
                                                                                                className="bg-white border-2 border-gray-300 hover:border-gray-400 text-gray-700 font-medium py-3 px-8 rounded-xl text-base transition-colors duration-200"
                                                                                        >
                                                                                                Browse File
                                                                                        </button>
                                                                                        <input
                                                                                                type="file"
                                                                                                ref={fileInputRef}
                                                                                                onChange={handleFileInput}
                                                                                                accept=".csv,.xlsx,.xls"
                                                                                                className="hidden"
                                                                                        />
                                                                                </>
                                                                        ) : (
                                                                                <div className="space-y-4">
                                                                                        {/* File Info */}
                                                                                        <div className="flex items-center justify-between p-4 bg-white rounded-lg border-2">
                                                                                                <div className="flex items-center space-x-3">
                                                                                                        <div className="text-2xl">
                                                                                                                {getFileIcon(uploadedFile.name)}
                                                                                                        </div>
                                                                                                        <div className="text-left">
                                                                                                                <p className="font-semibold text-gray-800 text-base">{uploadedFile.name}</p>
                                                                                                                <p className="text-sm text-gray-500">
                                                                                                                        {(uploadedFile.size / 1024).toFixed(0)} KB of {(uploadedFile.size / 1024).toFixed(0)} KB
                                                                                                                </p>
                                                                                                        </div>
                                                                                                </div>
                                                                                                <button
                                                                                                        onClick={removeFile}
                                                                                                        className="text-gray-400 hover:text-red-500 p-2 rounded-full hover:bg-gray-100 transition-all"
                                                                                                >
                                                                                                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                                                                                                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                                                                                        </svg>
                                                                                                </button>
                                                                                        </div>
                                                                                        
                                                                                        {/* Progress Bar */}
                                                                                        <div className="w-full bg-gray-200 rounded-full h-2">
                                                                                                <div 
                                                                                                        className={`${tw.bgPrimary} h-2 rounded-full transition-all duration-300 ease-out`}
                                                                                                        style={{ width: `${uploadProgress}%` }}
                                                                                                ></div>
                                                                                        </div>
                                                                                        
                                                                                        {/* Upload Status */}
                                                                                        <div className="flex items-center justify-between text-sm">
                                                                                                <span className={`${tw.textPrimary} font-medium`}>
                                                                                                        {uploadProgress < 100 ? 'Uploading...' : 'Upload Complete'}
                                                                                                </span>
                                                                                                <span className="text-gray-500">{uploadProgress}%</span>
                                                                                        </div>
                                                                        </div>
                                                                )}
                                                        </div>

                                                        {/* Next Button - Shows when upload is complete */}
                                                        {uploadedFile && uploadProgress === 100 && (
                                                                <div className="mt-6 text-center">
                                                                        <button
                                                                                onClick={handleNext}
                                                                                className={`${tw.bgPrimary} hover:bg-opacity-90 text-white font-semibold py-3 px-10 rounded-xl text-base transition-colors duration-200 shadow-lg hover:shadow-xl`}
                                                                        >
                                                                                Next
                                                                        </button>
                                                                </div>
                                                        )}
                                                </div>                                                        {/* Vertical Divider */}
                                                        <div className="w-px bg-gray-300 self-stretch"></div>

                                                        {/* Instructions Section */}
                                                        <div className="w-80">
                                                                <h3 className="font-bold text-gray-800 mb-4 text-lg">Instructions :</h3>
                                                                <div className="space-y-4 text-sm text-gray-600">
                                                                        <div className="p-3 ">
                                                                                <p className="font-semibold text-gray-700 mb-1 text-base">1. Supported Formats</p>
                                                                                <p>CSV (.csv), Excel (.xlsx, .xls)</p>
                                                                        </div>
                                                                        <div className="p-3 ">
                                                                                <p className="font-semibold text-gray-700 mb-1 text-base">2. File Size Limit</p>
                                                                                <p>Maximum 10MB per file</p>
                                                                        </div>
                                                                        <div className="p-3 ">
                                                                                <p className="font-semibold text-gray-700 mb-1 text-base">3. Upload Methods</p>
                                                                                <p>Drag & drop or click browse button</p>
                                                                        </div>
                                                                        <div className="p-3">
                                                                                <p className="font-semibold text-gray-700 mb-1 text-base">4. Data Requirements</p>
                                                                                <p>Ensure proper column headers are included</p>
                                                                        </div>
                                                                </div>
                                                        </div>
                                                </div>
                                        </div>
                                </div>
                        </div>
                </div>        
        );
};

export default GraphPage;