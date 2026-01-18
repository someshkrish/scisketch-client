import { useState, useRef } from 'react';
import { IoArrowBack, IoDocumentText } from 'react-icons/io5';
import { FaFileExcel, FaFileCsv } from 'react-icons/fa';

const GraphPage = () => {
        const [uploadedFile, setUploadedFile] = useState(null);
        const [isDragOver, setIsDragOver] = useState(false);
        const [uploadProgress, setUploadProgress] = useState(0);
        const fileInputRef = useRef(null);

        const getFileIcon = (fileName) => {
                const extension = fileName.split('.').pop().toLowerCase();
                if (extension === 'csv') {
                        return <FaFileCsv className="text-green-500" />;
                } else if (extension === 'xlsx' || extension === 'xls') {
                        return <FaFileExcel className="text-green-600" />;
                }
                return <IoDocumentText className="text-blue-500" />;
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
                        console.log('Processing file:', uploadedFile.name);
                        // Add your file processing logic here
                }
        };

        return (
                <div className="relative w-screen h-screen overflow-hidden shift-background-container">
                        {/* Animated Shift Background */}
                        <div className="absolute inset-0 w-full h-full animate-gradient-shift"></div>
                        
                        {/* Overlay pattern for depth */}
                        <div className="absolute inset-0 w-full h-full opacity-30 bg-[radial-gradient(circle_at_1px_1px,_rgba(0,0,0,0.1)_1px,_transparent_0)] bg-[length:20px_20px]"></div>
                        
                        {/* Content */}
                        <div className="relative z-10 flex items-center justify-center min-h-screen p-8">
                                <div className="max-w-6xl w-full">
                                        <div className="bg-white rounded-3xl shadow-xl p-12">
                                                {/* Back Arrow */}
                                                <div className="mb-8">
                                                        <button className="text-gray-600 hover:text-gray-800 text-3xl flex items-center">
                                                                <IoArrowBack />
                                                        </button>
                                                </div>

                                                {/* Main Content with Vertical Divider */}
                                                <div className="flex gap-12">
                                                        {/* Upload Section */}
                                                        <div className="flex-1">
                                                                {/* Upload Area */}
                                                                <div 
                                                                        className={`border-2 border-dashed rounded-3xl p-16 text-center transition-all duration-300 ${
                                                                                isDragOver 
                                                                                        ? 'border-blue-400 bg-blue-50' 
                                                                                        : 'border-blue-300 bg-blue-50'
                                                                        }`}
                                                                        onDragOver={handleDragOver}
                                                                        onDragLeave={handleDragLeave}
                                                                        onDrop={handleDrop}
                                                                >
                                                                        {!uploadedFile ? (
                                                                                <>
                                                                                        <div className="text-8xl mb-8 text-blue-400">
                                                                                                <IoDocumentText className="mx-auto" />
                                                                                        </div>
                                                                                        <h3 className="text-2xl font-medium text-gray-700 mb-8">
                                                                                                Choose a file or drag & drop it here
                                                                                        </h3>
                                                                                        <button
                                                                                                onClick={() => fileInputRef.current?.click()}
                                                                                                className="bg-white border-2 border-gray-300 hover:border-gray-400 text-gray-700 font-medium py-4 px-10 rounded-xl text-lg transition-colors duration-200"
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
                                                                                <div className="space-y-6">
                                                                                        {/* File Info */}
                                                                                        <div className="flex items-center justify-between p-6 bg-white rounded-xl border-2">
                                                                                                <div className="flex items-center space-x-4">
                                                                                                        <div className="text-3xl">
                                                                                                                {getFileIcon(uploadedFile.name)}
                                                                                                        </div>
                                                                                                        <div className="text-left">
                                                                                                                <p className="font-semibold text-gray-800 text-lg">{uploadedFile.name}</p>
                                                                                                                <p className="text-base text-gray-500">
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
                                                                                        <div className="w-full bg-gray-200 rounded-full h-3">
                                                                                                <div 
                                                                                                        className="bg-blue-500 h-3 rounded-full transition-all duration-300 ease-out"
                                                                                                        style={{ width: `${uploadProgress}%` }}
                                                                                                ></div>
                                                                                        </div>
                                                                                        
                                                                                        {/* Upload Status */}
                                                                                        <div className="flex items-center justify-between text-base">
                                                                                                <span className="text-blue-600 font-medium">
                                                                                                        {uploadProgress < 100 ? 'Uploading...' : 'Upload Complete'}
                                                                                                </span>
                                                                                                <span className="text-gray-500">{uploadProgress}%</span>
                                                                                        </div>
                                                                        </div>
                                                                )}
                                                        </div>

                                                        {/* Next Button - Shows when upload is complete */}
                                                        {uploadedFile && uploadProgress === 100 && (
                                                                <div className="mt-8 text-center">
                                                                        <button
                                                                                onClick={handleNext}
                                                                                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-4 px-12 rounded-xl text-lg transition-colors duration-200 shadow-lg hover:shadow-xl"
                                                                        >
                                                                                Next
                                                                        </button>
                                                                </div>
                                                        )}
                                                </div>                                                        {/* Vertical Divider */}
                                                        <div className="w-px bg-gray-300 self-stretch"></div>

                                                        {/* Instructions Section */}
                                                        <div className="w-96">
                                                                <h3 className="font-bold text-gray-800 mb-6 text-xl">Instructions :</h3>
                                                                <div className="space-y-5 text-base text-gray-600">
                                                                        <div className="p-4 ">
                                                                                <p className="font-semibold text-gray-700 mb-2 text-lg">1. Supported Formats</p>
                                                                                <p>CSV (.csv), Excel (.xlsx, .xls)</p>
                                                                        </div>
                                                                        <div className="p-4 ">
                                                                                <p className="font-semibold text-gray-700 mb-2 text-lg">2. File Size Limit</p>
                                                                                <p>Maximum 10MB per file</p>
                                                                        </div>
                                                                        <div className="p-4 ">
                                                                                <p className="font-semibold text-gray-700 mb-2 text-lg">3. Upload Methods</p>
                                                                                <p>Drag & drop or click browse button</p>
                                                                        </div>
                                                                        <div className="p-4">
                                                                                <p className="font-semibold text-gray-700 mb-2 text-lg">4. Data Requirements</p>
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